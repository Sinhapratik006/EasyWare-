'use client';

import { useState } from 'react';
import { Field, Panel, download, useSaved } from '../../creator/shared';

const STATUSES = ['Open', 'Planned', 'In progress', 'Done'];
const csvCell = value => `"${String(value).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

export default function VotingBoard() {
  const [ideas, setIdeas] = useSaved('voting-board', []);
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('All');

  const shown = ideas.filter(i => status === 'All' || i.status === status).sort((a, b) => b.votes - a.votes);
  const change = (id, fields) => setIdeas(ideas.map(i => (i.id === id ? { ...i, ...fields } : i)));

  const add = e => {
    e.preventDefault();
    setIdeas([...ideas, { id: crypto.randomUUID(), title: title.trim(), votes: 1, status: 'Open' }]);
    setTitle('');
  };
  const exportCsv = () => download(`\uFEFF${[['Feature', 'Votes', 'Status'], ...shown.map(i => [i.title, i.votes, i.status])].map(row => row.map(csvCell).join(',')).join('\r\n')}`, 'feature-votes.csv', 'text/csv');

  return (
    <div className="space-y-6">
      <Panel>
        <form onSubmit={add} className="flex flex-wrap items-end gap-3">
          <Field className="flex-1 min-w-64" label="Feature idea" value={title} onChange={setTitle} placeholder="e.g. Dark mode" />
          <button disabled={!title.trim()} className="btn btn-primary">Add idea</button>
          <Field label="Show" value={status} onChange={setStatus} options={['All', ...STATUSES]} />
          <button type="button" onClick={exportCsv} disabled={!shown.length} className="btn btn-secondary">Download CSV</button>
        </form>
        <p className="mt-4 text-sm text-(--muted)">
          This board is saved in this browser only. Use it to count votes in a meeting or from support messages. People on other devices cannot see it or vote.
        </p>
      </Panel>
      {!shown.length && <p className="panel p-5">No ideas here yet.</p>}
      <ul className="space-y-4">
        {shown.map(idea => (
          <li key={idea.id} className="panel flex flex-wrap items-center gap-4 p-4">
            <div className="flex items-center gap-2">
              <button onClick={() => change(idea.id, { votes: Math.max(0, idea.votes - 1) })} aria-label={`Remove a vote from ${idea.title}`} className="btn btn-secondary">−</button>
              <span className="display min-w-10 text-center text-2xl">{idea.votes}</span>
              <button onClick={() => change(idea.id, { votes: idea.votes + 1 })} aria-label={`Vote for ${idea.title}`} className="btn btn-primary">+</button>
            </div>
            <p className="flex-1 min-w-40 font-bold wrap-anywhere">{idea.title}</p>
            <select aria-label={`Status of ${idea.title}`} value={idea.status} onChange={e => change(idea.id, { status: e.target.value })} className="field w-auto">
              {STATUSES.map(s => <option key={s}>{s}</option>)}
            </select>
            <button onClick={() => setIdeas(ideas.filter(i => i.id !== idea.id))} className="text-sm font-bold text-(--danger) hover:underline">Remove</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
