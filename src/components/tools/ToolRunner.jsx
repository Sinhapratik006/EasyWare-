'use client';

import { useEffect, useId, useState } from 'react';
import { aiErrorText, useSaved } from '../creator/shared';
import ApiKeyButton from '../ui/ApiKeyButton';
import { findTool } from '../../tools';

function CopyButton({ value, label = 'Copy' }) {
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), 1500);
    return () => clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copied');
    } catch {
      setStatus('Copy failed');
    }
  };

  return (
    <button onClick={copy} aria-live="polite" className="shrink-0 text-[13px] font-medium text-(--primary) hover:underline">
      {status || label}
    </button>
  );
}

function ToolInput({ input, value, onChange }) {
  const id = useId();

  if (input.type === 'checkbox') {
    return (
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} className="size-4 accent-(--primary)" />
        {input.label}
      </label>
    );
  }

  const common = { id, value, onChange: e => onChange(e.target.value), className: 'field' };
  let control;
  if (input.type === 'textarea') {
    control = <textarea {...common} rows={input.rows} spellCheck={false} placeholder={input.placeholder} className="field font-mono text-[13px]" />;
  } else if (input.type === 'select') {
    control = (
      <select {...common}>
        {input.options.map(([optionValue, label]) => <option key={optionValue} value={optionValue}>{label}</option>)}
      </select>
    );
  } else {
    control = (
      <input {...common} type={input.type} step={input.type === 'number' ? 'any' : undefined}
        placeholder={input.placeholder} autoComplete="off" spellCheck={false} className={`field ${input.type === 'color' ? 'h-11 p-1' : ''}`} />
    );
  }

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="label">{input.label}</label>
        {input.open !== undefined && (
          <label className="shrink-0 text-[13px] font-bold text-(--primary) underline cursor-pointer focus-within:outline-2">
            Open file
            <input type="file" accept={input.open || undefined} className="sr-only" aria-label={`Open a file for: ${input.label}`}
              onChange={async e => {
                const [file] = e.target.files;
                e.target.value = '';
                if (file) onChange(await file.text());
              }} />
          </label>
        )}
      </div>
      {control}
    </div>
  );
}

function Cell({ value }) {
  if (value === null || typeof value !== 'object') return value;
  // Some addresses come from other sites, so only web links are allowed.
  return /^https?:\/\//.test(value.url)
    ? <a href={value.url} target="_blank" rel="noopener noreferrer" className="font-bold text-(--primary) underline">{value.text}</a>
    : value.text;
}

// Short values, such as dates and counts, stay on one line. Long text wraps.
const cellWidth = value => (String(value?.text ?? value).length < 18 ? 'whitespace-nowrap' : 'min-w-36 wrap-anywhere');

function ResultTable({ head, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-(--surface-alt)">
          <tr>{head.map(h => <th key={h} scope="col" className="px-3 py-2 border-b border-(--border)">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-(--border) last:border-b-0 align-top">
              {row.map((value, j) => <td key={j} className={`px-3 py-2 ${cellWidth(value)}`}><Cell value={value} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ToolResult({ output }) {
  if (typeof output === 'string') {
    return <pre className="p-4 overflow-x-auto font-mono text-[13px] leading-relaxed whitespace-pre-wrap wrap-anywhere">{output}</pre>;
  }

  return (
    <>
      {output.sample && (
        <p className="m-4 px-4 py-6 border border-(--border) text-lg" style={output.sample}>Sample text</p>
      )}
      {output.image && (
        <div className="p-4">
          {/* A generated data URL gains nothing from next/image. */}
          <img src={output.image} alt="Generated QR code" width={240} height={240} />
          <a href={output.image} download="qr-code.png" className="btn btn-secondary mt-4">Download PNG</a>
        </div>
      )}
      {output.rows?.length > 0 && (
        <dl className={output.table ? 'border-b border-(--border)' : ''}>
          {output.rows.map(([label, value], i) => (
            <div key={i} className="flex items-start justify-between gap-4 px-4 py-2.5 border-b border-(--border) last:border-b-0">
              <div className="min-w-0">
                <dt className="text-[13px] text-(--muted)">{label}</dt>
                <dd className="font-mono text-[13px] whitespace-pre-wrap wrap-anywhere">{value}</dd>
              </div>
              <CopyButton value={value} />
            </div>
          ))}
        </dl>
      )}
      {output.table && <ResultTable {...output.table} />}
    </>
  );
}

function ResultPanel({ title, output, error, busy, file, empty }) {
  return (
    <section aria-label={title} className="panel min-w-0">
      <div className="flex items-center justify-between gap-4 px-4 py-2 border-b-3 border-(--ink) bg-(--primary-soft)">
        <h2 className="display text-xl">{title}</h2>
        {typeof output === 'string' && (
          <div className="flex gap-4">
            {file && <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(output)}`} download={file} className="text-[13px] font-medium text-(--primary) hover:underline">Download</a>}
            <CopyButton value={output} />
          </div>
        )}
      </div>
      {busy && <p role="status" className="p-4 font-bold">Working…</p>}
      {error && <p role="status" className="p-4 text-sm whitespace-pre-wrap wrap-anywhere text-(--danger)">{error}</p>}
      {output !== undefined && <ToolResult output={output} />}
      {empty && !busy && !error && output === undefined && <p className="p-4 text-(--muted)">{empty}</p>}
    </section>
  );
}

// Runs a task when its button is pressed.
function useTask() {
  const [state, setState] = useState({});
  const start = async (task, errorText = e => e.message) => {
    setState({ busy: true });
    try {
      setState({ output: await task() });
    } catch (e) {
      setState({ error: errorText(e) });
    }
  };
  return [state, start];
}

export default function ToolRunner({ id }) {
  const tool = findTool(id);
  const [changes, setChanges] = useSaved(tool.save ? `tool-${id}` : null, {});
  const [runCount, setRunCount] = useState(0);
  const [live, setLive] = useState({});
  const [action, startAction] = useTask();
  const [ai, startAi] = useTask();

  const values = { ...Object.fromEntries(tool.inputs.map(i => [i.key, i.value])), ...changes };
  const key = JSON.stringify(values);
  const isLive = Boolean(tool.run && !tool.action);

  // Run shortly after the last change, ignoring results that arrive out of date.
  useEffect(() => {
    if (!isLive) return;
    let current = true;
    const timer = setTimeout(async () => {
      let next;
      try {
        next = { output: await tool.run(JSON.parse(key)) };
      } catch (e) {
        next = { error: e.message };
      }
      if (current) setLive(next);
    }, 120);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [tool, isLive, key, runCount]);

  const file = tool.fileFor?.(values) ?? tool.file;
  const aiStarted = ai.busy || ai.error || ai.output !== undefined;
  const aiButton = tool.ask ? tool.askLabel : tool.action;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <section aria-label="Input" className="panel min-w-0 p-4 sm:p-5 space-y-4">
        {tool.inputs.map(input => (
          <ToolInput key={input.key} input={input} value={values[input.key]}
            onChange={value => setChanges(previous => ({ ...previous, [input.key]: value }))} />
        ))}
        <div className="flex flex-wrap gap-3 empty:hidden">
          {tool.action && (
            <button disabled={action.busy} className="btn btn-primary"
              onClick={() => startAction(() => tool.run(values), tool.sends && !tool.ask ? aiErrorText : undefined)}>
              {action.busy ? 'Working…' : tool.action}
            </button>
          )}
          {tool.ask && (
            <button disabled={ai.busy} className={`btn ${tool.action ? 'btn-secondary' : 'btn-primary'}`} onClick={() => startAi(async () => tool.ask(values), aiErrorText)}>
              {ai.busy ? 'Thinking…' : tool.askLabel}
            </button>
          )}
          {tool.generate && <button onClick={() => setRunCount(runCount + 1)} className="btn btn-primary">Generate again</button>}
        </div>
        <div className="space-y-1 text-[13px] text-(--muted) empty:hidden">
          {tool.contacts && <p>“{tool.action}” contacts {tool.contacts}.</p>}
          {tool.sends && <p>“{aiButton}” sends {tool.sends} to Anthropic’s Claude.</p>}
          {tool.sends && <ApiKeyButton />}
          {tool.save && <p>Your entries are saved in this browser only.</p>}
        </div>
      </section>

      <div className="min-w-0 space-y-6">
        {(aiStarted || !tool.run) && (
          <ResultPanel title="AI answer" {...ai} file={tool.run ? undefined : file} empty={`Fill in the boxes, then press “${tool.askLabel}”.`} />
        )}
        {tool.run && <ResultPanel title="Result" {...(isLive ? live : action)} file={file} empty={tool.action && `Press “${tool.action}” to start.`} />}
      </div>
    </div>
  );
}
