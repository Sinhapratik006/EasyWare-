'use client';

import { useState } from 'react';
import { AI_MODELS, DEFAULT_MODEL } from '../../../config/models';
import { callAi } from '../../../services/aiService';
import { Field, Panel, copyText, useAi, useSaved } from '../../creator/shared';
import ApiKeyButton from '../../ui/ApiKeyButton';

const newStep = (name, prompt) => ({ id: crypto.randomUUID(), name, prompt, model: DEFAULT_MODEL });
const EXAMPLE = () => [
  newStep('Find the facts', 'List the facts in this text as short bullets.\n\n{{input}}'),
  newStep('Write the post', 'Write a LinkedIn post under 120 words from these facts. Use nothing else.\n\n{{previous}}'),
];

export default function WorkflowBuilder() {
  const [steps, setSteps] = useSaved('ai-workflow', EXAMPLE());
  const [input, setInput] = useState('');
  const [results, setResults] = useState({});
  const [current, setCurrent] = useState(null);
  const { busy, run } = useAi();

  const change = (id, fields) => setSteps(steps.map(s => (s.id === id ? { ...s, ...fields } : s)));
  const move = (i, by) => {
    const next = [...steps];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setSteps(next);
  };

  const start = () => run('workflow', async () => {
    setResults({});
    let previous = input;
    try {
      for (const step of steps) {
        setCurrent(step.id);
        // Functions, so "$" in an answer is not read as a replacement pattern.
        const prompt = step.prompt.replace(/\{\{\s*(input|previous)\s*\}\}/g, (_, name) => (name === 'input' ? input : previous));
        previous = (await callAi({ prompt, model: step.model, systemPrompt: 'Carry out this one step. Return only the result, in plain text.' })).text;
        const text = previous;
        setResults(r => ({ ...r, [step.id]: text }));
      }
    } finally {
      setCurrent(null);
    }
  });

  return (
    <div className="space-y-6">
      <Panel title="Starting text">
        <Field label="This replaces {{input}} in your steps" rows={5} value={input} onChange={setInput} />
        <div className="flex flex-wrap gap-3 mt-4">
          <button onClick={start} disabled={Boolean(busy) || !input.trim() || !steps.length || steps.some(s => !s.prompt.trim())} className="btn btn-primary">{busy ? 'Running…' : `Run ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}`}</button>
        </div>
        <p className="mt-3 text-sm text-(--muted)">Each step is one request to Anthropic’s Claude. Steps are saved in this browser.</p>
        <ApiKeyButton />
      </Panel>
      <ol className="space-y-6">
        {steps.map((step, i) => (
          <li key={step.id}>
            <Panel title={`Step ${i + 1}`} actions={(
              <>
                <button onClick={() => move(i, -1)} disabled={!i || Boolean(busy)} className="btn btn-text">Move up</button>
                <button onClick={() => move(i, 1)} disabled={i === steps.length - 1 || Boolean(busy)} className="btn btn-text">Move down</button>
                <button onClick={() => setSteps(steps.filter(s => s.id !== step.id))} disabled={Boolean(busy)} className="btn btn-text text-(--danger)">Remove</button>
              </>
            )}>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-4">
                  <Field label="Name" value={step.name} onChange={name => change(step.id, { name })} />
                  <Field label="Prompt" rows={6} value={step.prompt} onChange={prompt => change(step.id, { prompt })} hint="Use {{previous}} for the answer of the step before, or {{input}} for the starting text." />
                  <Field label="Model" value={step.model} onChange={model => change(step.id, { model })} options={AI_MODELS.map(m => ({ id: m.id, label: m.name }))} />
                </div>
                <div className="min-w-0">
                  <p className="label">Answer</p>
                  <div aria-live="polite" className="min-h-32 p-3 border border-(--border) bg-(--surface-alt) whitespace-pre-wrap wrap-anywhere">
                    {current === step.id ? 'Working…' : results[step.id] ?? 'Run the workflow to see the answer.'}
                  </div>
                  {results[step.id] && <button onClick={() => copyText(results[step.id])} className="mt-2 text-sm font-bold text-(--primary) underline">Copy</button>}
                </div>
              </div>
            </Panel>
          </li>
        ))}
      </ol>
      <button onClick={() => setSteps([...steps, newStep('', '{{previous}}')])} disabled={Boolean(busy) || steps.length >= 10} className="btn btn-secondary">Add step</button>
    </div>
  );
}
