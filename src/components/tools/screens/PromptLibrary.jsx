'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { callClaude } from '../../../services/aiService';
import { base64ToText, bytesToBase64, toBytes, toUrlSafe } from '../../../tools/helpers';
import { Field, Panel, copyText, useAi, useSaved } from '../../creator/shared';
import ApiKeyButton from '../../ui/ApiKeyButton';

const create = fields => ({ id: crypto.randomUUID(), title: '', tags: '', text: '', versions: [], ...fields });
const variables = text => [...new Set([...text.matchAll(/\{\{\s*([\w -]+?)\s*\}\}/g)].map(m => m[1]))];

// A shared prompt travels in the part of the address after "#", which browsers do not send to the server.
function sharedPrompt() {
  try {
    const { t, g, p } = JSON.parse(base64ToText(window.location.hash.slice(1)));
    return typeof p === 'string' ? create({ title: String(t ?? ''), tags: String(g ?? ''), text: p }) : null;
  } catch {
    return null;
  }
}

function Editor({ prompt, onChange, onRemove }) {
  const [values, setValues] = useState({});
  const [answer, setAnswer] = useState('');
  const { busy, run } = useAi();
  const names = variables(prompt.text);
  const filled = prompt.text.replace(/\{\{\s*([\w -]+?)\s*\}\}/g, (all, name) => values[name] || all);

  const saveVersion = () => {
    if (prompt.versions[0]?.text === prompt.text) return toast('Nothing changed since the last version');
    onChange({ versions: [{ at: Date.now(), text: prompt.text }, ...prompt.versions].slice(0, 20) });
    toast.success('Version saved');
  };
  const share = () => {
    const data = toUrlSafe(bytesToBase64(toBytes(JSON.stringify({ t: prompt.title, g: prompt.tags, p: prompt.text }))));
    copyText(`${window.location.origin}/tools/prompt-library#${data}`);
  };

  return (
    <Panel title={prompt.title || 'New prompt'} actions={<button onClick={onRemove} className="btn btn-text text-(--danger)">Delete</button>}>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Title" value={prompt.title} onChange={title => onChange({ title })} />
        <Field label="Tags" value={prompt.tags} onChange={tags => onChange({ tags })} placeholder="writing, email" />
      </div>
      <Field className="mt-4" label="Prompt" rows={9} value={prompt.text} onChange={text => onChange({ text })} hint="Write {{name}} for a part you want to fill in each time." />
      {names.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-4 mt-4">
          {names.map(name => <Field key={name} label={`{{${name}}}`} value={values[name] ?? ''} onChange={value => setValues({ ...values, [name]: value })} />)}
        </div>
      )}
      <div className="flex flex-wrap gap-3 mt-5">
        <button onClick={() => copyText(filled)} disabled={!prompt.text.trim()} className="btn btn-primary">Copy prompt</button>
        <button onClick={() => run('test', async () => setAnswer(await callClaude(filled, 'Answer the request directly.')))} disabled={!prompt.text.trim() || Boolean(busy)} className="btn btn-secondary">{busy ? 'Testing…' : 'Test with AI'}</button>
        <button onClick={saveVersion} disabled={!prompt.text.trim()} className="btn btn-secondary">Save version</button>
        <button onClick={share} disabled={!prompt.text.trim()} className="btn btn-secondary">Copy share link</button>
      </div>
      {answer && <div className="mt-4 p-3 border border-(--border) bg-(--surface-alt) whitespace-pre-wrap wrap-anywhere">{answer}</div>}
      {prompt.versions.length > 0 && (
        <details className="mt-5">
          <summary className="font-bold cursor-pointer">Versions ({prompt.versions.length})</summary>
          <ul className="mt-2 space-y-3">
            {prompt.versions.map(version => (
              <li key={version.at} className="p-3 border border-(--border)">
                <p className="text-sm font-bold">{new Date(version.at).toLocaleString()}</p>
                <p className="my-1 text-sm whitespace-pre-wrap wrap-anywhere line-clamp-4">{version.text}</p>
                <button onClick={() => onChange({ text: version.text })} className="text-sm font-bold text-(--primary) underline">Use this version</button>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="mt-4 text-sm text-(--muted)">“Test with AI” sends the prompt to Anthropic’s Claude.</p>
      <ApiKeyButton />
    </Panel>
  );
}

export default function PromptLibrary() {
  const [prompts, setPrompts] = useSaved('prompt-library', []);
  const [shared, setShared] = useState(sharedPrompt);
  const [openId, setOpenId] = useState(null);
  const [query, setQuery] = useState('');

  const open = prompts.find(p => p.id === openId);
  const shown = prompts.filter(p => `${p.title} ${p.tags} ${p.text}`.toLowerCase().includes(query.toLowerCase()));

  const add = prompt => {
    setPrompts([prompt, ...prompts]);
    setOpenId(prompt.id);
  };
  const closeShared = () => {
    setShared(null);
    window.history.replaceState(null, '', window.location.pathname);
  };

  return (
    <div className="space-y-6">
      {shared && (
        <Panel title="Someone shared a prompt">
          <p className="font-bold">{shared.title || 'Untitled'}</p>
          <p className="my-3 max-h-60 overflow-auto whitespace-pre-wrap wrap-anywhere">{shared.text}</p>
          <div className="flex gap-3">
            <button onClick={() => { add(shared); closeShared(); }} className="btn btn-primary">Save to my library</button>
            <button onClick={closeShared} className="btn btn-secondary">Dismiss</button>
          </div>
        </Panel>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
        <Panel>
          <button onClick={() => add(create())} className="btn btn-primary w-full">New prompt</button>
          <Field className="mt-4" label="Search" type="search" value={query} onChange={setQuery} />
          <ul className="mt-4 space-y-2">
            {shown.map(p => (
              <li key={p.id}>
                <button onClick={() => setOpenId(p.id)} aria-pressed={p.id === openId} className={`w-full px-3 py-2 border border-(--border) text-left ${p.id === openId ? 'fill-yellow' : 'hover:bg-(--primary-soft)'}`}>
                  <span className="block font-bold wrap-anywhere">{p.title || 'Untitled'}</span>
                  {p.tags && <span className="block text-sm wrap-anywhere">{p.tags}</span>}
                </button>
              </li>
            ))}
          </ul>
          {!shown.length && <p className="text-(--muted)">{prompts.length ? 'No prompts match.' : 'No prompts yet.'}</p>}
          <p className="mt-4 text-sm text-(--muted)">Saved in this browser.</p>
        </Panel>
        {open ? (
          <Editor key={open.id} prompt={open} onChange={fields => setPrompts(list => list.map(p => (p.id === open.id ? { ...p, ...fields } : p)))}
            onRemove={() => { if (confirm('Delete this prompt?')) { setPrompts(prompts.filter(p => p.id !== open.id)); setOpenId(null); } }} />
        ) : <p className="panel p-5">Choose a prompt, or make a new one.</p>}
      </div>
    </div>
  );
}
