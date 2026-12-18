'use client';

import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import toast, { Toaster } from 'react-hot-toast';
import ApiKeyButton from '../ui/ApiKeyButton';

const noSubscription = () => () => {};

// Renders children only in the browser, so they can read localStorage in their first render.
export function BrowserOnly({ children }) {
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  return (
    <>
      {ready ? children : <p className="text-(--muted)">Loading…</p>}
      <Toaster position="bottom-right" toastOptions={{
        style: { background: 'var(--surface)', color: 'var(--text)', border: '3px solid var(--ink)', borderRadius: '6px', fontWeight: 700 },
      }} />
    </>
  );
}

export function readSaved(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// State kept in this browser. Without a key it is normal state.
export function useSaved(key, initial) {
  const [value, setValue] = useState(() => (key ? readSaved(key, initial) : initial));
  useEffect(() => {
    if (key && !save(key, value)) toast.error('Could not save in this browser. Its storage may be full or turned off.', { id: 'storage' });
  }, [key, value]);
  return [value, setValue];
}

// For adding to another tool's list without opening that tool.
export function addSaved(key, item) {
  return save(key, [...readSaved(key, []), item]);
}

export const aiErrorText = error =>
  (error.message.includes('API_KEY') ? 'AI is not set up on this site yet. Choose “Use your own API key” to turn it on.' : error.message);

export function useAi() {
  const [busy, setBusy] = useState(null);

  const run = async (name, task) => {
    setBusy(name);
    try {
      await task();
    } catch (e) {
      toast.error(aiErrorText(e));
    } finally {
      setBusy(null);
    }
  };

  return { busy, run };
}

export const AiNote = ({ what }) => (
  <div className="text-[13px] text-(--muted)">
    <p>AI buttons send {what} to Anthropic’s Claude. Everything else stays in this browser.</p>
    <ApiKeyButton />
  </div>
);

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied');
  } catch {
    toast.error('Copy failed');
  }
}

export function download(content, name, type = 'text/plain') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileName = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 50) || 'easyware';

export function Field({ label, hint, value, onChange, options, rows, className = '', ...rest }) {
  const id = useId();
  const common = {
    id, value, onChange: e => onChange(e.target.value), className: 'field',
    'aria-describedby': hint ? `${id}-hint` : undefined, ...rest,
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      {options
        ? <select {...common}>{options.map(o => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o.id} value={o.id}>{o.label}</option>))}</select>
        : rows ? <textarea {...common} rows={rows} /> : <input {...common} />}
      {hint && <p id={`${id}-hint`} className="mt-1 text-[13px] text-(--muted)">{hint}</p>}
    </div>
  );
}

export function Panel({ title, actions, children, className = '' }) {
  return (
    <section className={`panel min-w-0 p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          {title && <h2 className="display text-2xl">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
