'use client';

import { useState } from 'react';
import { callAi } from '../../../services/aiService';
import { Field, copyText, useAi } from '../../creator/shared';

// A conversation. "request" holds the settings sent with every message, such as systemPrompt, model or pdf.
export default function Chat({ request, starters = [], disabled = false }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const { busy, run } = useAi();

  const send = text => run('chat', async () => {
    const next = [...messages, { role: 'user', content: text }];
    const answer = await callAi({ ...request, messages: next });
    setMessages([...next, { role: 'assistant', content: answer.text || '(No answer)' }]);
    setDraft('');
  });

  return (
    <div>
      {messages.length > 0 && (
        <ol aria-live="polite" className="mb-5 space-y-4">
          {messages.map((message, i) => (
            <li key={i} className={`p-3 border border-(--border) ${message.role === 'user' ? 'ml-6 sm:ml-16 fill-yellow' : 'mr-6 sm:mr-16 bg-(--surface-alt)'}`}>
              <p className="whitespace-pre-wrap wrap-anywhere">{message.content}</p>
              {message.role === 'assistant' && <button onClick={() => copyText(message.content)} className="mt-2 text-sm font-bold text-(--primary) underline">Copy</button>}
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-2 mb-4 empty:hidden">
        {starters.map(([label, text]) => <button key={label} onClick={() => send(text)} disabled={disabled || Boolean(busy)} className="btn btn-secondary">{label}</button>)}
      </div>
      <form onSubmit={e => { e.preventDefault(); send(draft.trim()); }}>
        <Field label="Your message" rows={3} value={draft} onChange={setDraft} disabled={disabled}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.currentTarget.form.requestSubmit(); }} />
        <div className="flex flex-wrap gap-3 mt-3">
          <button disabled={disabled || Boolean(busy) || !draft.trim()} className="btn btn-primary">{busy ? 'Thinking…' : 'Send'}</button>
          {messages.length > 0 && <button type="button" onClick={() => setMessages([])} disabled={Boolean(busy)} className="btn btn-text">Start again</button>}
        </div>
      </form>
    </div>
  );
}
