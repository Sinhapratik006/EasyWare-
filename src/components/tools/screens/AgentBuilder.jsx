'use client';

import { useMemo, useState } from 'react';
import { AI_MODELS, DEFAULT_MODEL } from '../../../config/models';
import { Field, Panel, useSaved } from '../../creator/shared';
import ApiKeyButton from '../../ui/ApiKeyButton';
import Chat from './Chat';

const FIRST = {
  id: 'example', name: 'Code reviewer', model: DEFAULT_MODEL, knowledge: '',
  role: 'You review code for a small team. Point out bugs first, then unclear names. Be kind and brief. Show a fixed version of each problem.',
};

export default function AgentBuilder() {
  const [agents, setAgents] = useSaved('ai-agents', [FIRST]);
  const [openId, setOpenId] = useState(agents[0]?.id);
  const agent = agents.find(a => a.id === openId);

  const request = useMemo(() => agent && {
    model: agent.model,
    systemPrompt: `You are "${agent.name}".\n\n${agent.role}${agent.knowledge.trim() ? `\n\nUse this information when it helps:\n<knowledge>\n${agent.knowledge}\n</knowledge>` : ''}\n\nWrite in plain text. If you do not know something, say so.`,
  }, [agent]);

  const add = () => {
    const created = { id: crypto.randomUUID(), name: 'New agent', model: DEFAULT_MODEL, role: '', knowledge: '' };
    setAgents([...agents, created]);
    setOpenId(created.id);
  };
  const change = fields => setAgents(agents.map(a => (a.id === openId ? { ...a, ...fields } : a)));
  const remove = () => {
    if (!confirm(`Delete “${agent.name}”?`)) return;
    const rest = agents.filter(a => a.id !== openId);
    setAgents(rest);
    setOpenId(rest[0]?.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        {agents.map(a => <button key={a.id} onClick={() => setOpenId(a.id)} aria-pressed={a.id === openId} className={`btn ${a.id === openId ? 'btn-primary' : 'btn-secondary'}`}>{a.name || 'Untitled'}</button>)}
        <button onClick={add} className="btn btn-secondary">New agent</button>
      </div>
      {agent && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <Panel title="Set it up" actions={<button onClick={remove} className="btn btn-text text-(--danger)">Delete</button>}>
            <div className="space-y-4">
              <Field label="Name" value={agent.name} onChange={name => change({ name })} />
              <Field label="What it should do and how" rows={7} value={agent.role} onChange={role => change({ role })} placeholder="Say who it helps, what it does, and what it must never do." />
              <Field label="What it should know (optional)" rows={6} value={agent.knowledge} onChange={knowledge => change({ knowledge })} placeholder="Paste prices, rules, answers or notes." />
              <Field label="Model" value={agent.model} onChange={model => change({ model })} options={AI_MODELS.map(m => ({ id: m.id, label: m.name }))} />
            </div>
            <p className="mt-4 text-sm text-(--muted)">Agents are saved in this browser. They answer from what you write here. They cannot browse the web or use your apps.</p>
          </Panel>
          <Panel title={`Chat with ${agent.name || 'your agent'}`}>
            <Chat key={agent.id} request={request} disabled={!agent.role.trim()} />
            <p className="mt-4 text-sm text-(--muted)">The setup and your messages are sent to Anthropic’s Claude.</p>
            <ApiKeyButton />
          </Panel>
        </div>
      )}
    </div>
  );
}
