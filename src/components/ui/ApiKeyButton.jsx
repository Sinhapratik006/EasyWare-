'use client';

import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { getApiKey, isApiKey, onApiKeyChange, setApiKey } from '../../services/apiKey';

// Lets visitors use their own Anthropic API key. Show it next to every AI button; all of them share one key.
export default function ApiKeyButton({ className = 'text-[13px] font-bold text-(--primary) underline' }) {
  const id = useId();
  const dialog = useRef(null);
  const saved = useSyncExternalStore(onApiKeyChange, getApiKey, () => '');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const reset = () => {
    setDraft('');
    setError('');
  };
  const save = e => {
    e.preventDefault();
    const key = draft.trim();
    if (!isApiKey(key)) return setError('This does not look like an Anthropic API key. It starts with “sk-ant-”.');
    setApiKey(key);
    dialog.current.close();
  };
  const remove = () => {
    setApiKey('');
    dialog.current.close();
  };

  return (
    <>
      <button type="button" onClick={() => dialog.current.showModal()} className={className}>
        {saved ? 'Using your API key' : 'Use your own API key'}
      </button>
      <dialog ref={dialog} onClose={reset} aria-labelledby={`${id}-title`}
        className="panel no-print m-auto w-[calc(100%-2rem)] max-w-md p-5 text-left text-base font-normal whitespace-normal text-(--text) backdrop:bg-black/60">
        <form onSubmit={save}>
          <h2 id={`${id}-title`} className="display text-2xl">Your Anthropic API key</h2>
          <p className="mt-2 text-sm">
            All AI features on this site will use your key, and Anthropic bills the usage to your account.{' '}
            <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener noreferrer" className="font-bold text-(--primary) underline">Get a key</a>
          </p>
          {saved && <p className="mt-3 text-sm font-bold">Saved key: ends in {saved.slice(-4)}</p>}
          <label htmlFor={id} className="label mt-4">{saved ? 'Replace with' : 'API key'}</label>
          <input id={id} type="password" value={draft} onChange={e => { setDraft(e.target.value); setError(''); }}
            placeholder="sk-ant-…" autoComplete="off" spellCheck={false} className="field"
            aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} />
          {error && <p id={`${id}-error`} role="alert" className="mt-1 text-[13px] text-(--danger)">{error}</p>}
          <p className="mt-3 text-[13px] text-(--muted)">
            The key is saved in this browser. Each AI request passes it through this site’s server to Anthropic; the server does not save it. Remove it when you finish on a shared computer.
          </p>
          <div className="flex flex-wrap gap-3 mt-4">
            <button disabled={!draft.trim()} className="btn btn-primary">Save key</button>
            {saved && <button type="button" onClick={remove} className="btn btn-secondary">Remove key</button>}
            <button type="button" onClick={() => dialog.current.close()} className="btn btn-text">Cancel</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
