'use client';

import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Field, Panel, copyText, useSaved } from '../../creator/shared';

const pretty = body => {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
};

function Replay({ request }) {
  const [url, setUrl] = useSaved('webhook-replay', 'http://localhost:4000/webhook');
  const [busy, setBusy] = useState(false);

  const replay = async () => {
    setBusy(true);
    try {
      const type = request.headers.find(([name]) => name === 'content-type')?.[1];
      const response = await fetch(url, {
        method: request.method,
        headers: type ? { 'Content-Type': type } : {},
        body: request.method === 'GET' || !request.body ? undefined : request.body,
      });
      toast(`${response.ok ? 'Replayed' : 'Sent, but'}: status ${response.status}`);
    } catch {
      toast.error('Could not reach that address. It must be running and allow this site (CORS). The curl command works without that.');
    } finally {
      setBusy(false);
    }
  };

  // Single quotes inside a shell string are written as '\''.
  const quote = value => `'${value.replace(/'/g, "'\\''")}'`;
  const curl = [`curl -X ${request.method} ${quote(url)}`,
    ...request.headers.filter(([name]) => !/^(host|content-length|connection|accept-encoding|x-forwarded-.*)$/.test(name)).map(([name, value]) => `-H ${quote(`${name}: ${value}`)}`),
    request.body && `--data-raw ${quote(request.body)}`].filter(Boolean).join(' \\\n  ');

  return (
    <div className="flex flex-wrap items-end gap-3 mt-4">
      <Field className="flex-1 min-w-56" label="Replay to" type="url" value={url} onChange={setUrl} />
      <button onClick={replay} disabled={busy} className="btn btn-primary">{busy ? 'Sending…' : 'Replay'}</button>
      <button onClick={() => copyText(curl)} className="btn btn-secondary">Copy as curl</button>
    </div>
  );
}

export default function WebhookInspector() {
  const [id, setId] = useSaved('webhook-inbox', crypto.randomUUID());
  const [requests, setRequests] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [problem, setProblem] = useState(null);

  const address = `${window.location.origin}/api/hooks/${id}`;
  const local = /^(localhost|127\.|\[::1\])/.test(window.location.hostname);
  const selected = requests.find(r => r.id === selectedId) ?? requests[0];

  useEffect(() => {
    let current = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch(`/api/hooks/${id}/requests`);
        if (!response.ok) throw new Error(`status ${response.status}`);
        const list = await response.json();
        if (current) {
          setRequests(list);
          setProblem(null);
        }
      } catch (e) {
        if (current) setProblem(e.message);
      }
    };
    load();
    const timer = setInterval(load, 3000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [id]);

  const sendTest = () => fetch(`${address}?source=test`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'order.paid', id: 42, amount: 499 }),
  }).then(() => toast.success('Test sent'), () => toast.error('The test could not be sent'));

  const clear = async () => {
    await fetch(`/api/hooks/${id}/requests`, { method: 'DELETE' });
    setRequests([]);
  };

  return (
    <div className="space-y-6">
      <Panel title="Your webhook address">
        <p className="p-3 border border-(--border) bg-(--surface-alt) font-mono text-sm wrap-anywhere">{address}</p>
        <div className="flex flex-wrap gap-3 mt-4">
          <button onClick={() => copyText(address)} className="btn btn-primary">Copy address</button>
          <button onClick={sendTest} className="btn btn-secondary">Send a test</button>
          <button onClick={clear} disabled={!requests.length} className="btn btn-secondary">Clear</button>
          <button onClick={() => { setId(crypto.randomUUID()); setRequests([]); }} className="btn btn-text">New address</button>
        </div>
        {local && <p className="mt-4 font-bold">This site is running on your computer, so outside services cannot reach this address. Put the site online, or use a tunnel such as cloudflared or ngrok.</p>}
        <p className="mt-3 text-sm text-(--muted)">
          The server keeps the last 30 requests for up to 24 hours. Anyone who knows the address can read them, so use test data and keep the address private.
        </p>
      </Panel>

      {problem && <p role="status" className="panel p-4 font-bold text-(--danger)">Could not load requests: {problem}</p>}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
        <Panel title={`Requests (${requests.length})`}>
          {!requests.length && <p className="text-(--muted)">Waiting for the first request. This list updates by itself.</p>}
          <ul className="space-y-2">
            {requests.map(r => (
              <li key={r.id}>
                <button onClick={() => setSelectedId(r.id)} aria-pressed={r === selected}
                  className={`w-full px-3 py-2 border border-(--border) text-left ${r === selected ? 'fill-yellow' : 'hover:bg-(--primary-soft)'}`}>
                  <span className="font-bold">{r.method}</span> {new Date(r.at).toLocaleTimeString()}
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        {selected && (
          <Panel title={`${selected.method} request`}>
            {selected.query && <p className="mb-4 font-mono text-sm wrap-anywhere">{selected.query}</p>}
            <h3 className="mb-1 font-bold">Body</h3>
            <pre className="p-3 max-h-96 overflow-auto border border-(--border) bg-(--surface-alt) font-mono text-[13px] whitespace-pre-wrap wrap-anywhere">{pretty(selected.body) || 'Empty'}</pre>
            {selected.cut && <p className="mt-1 text-sm font-bold text-(--danger)">Only the first 50 KB was kept.</p>}
            <Replay request={selected} />
            <details className="mt-5">
              <summary className="font-bold cursor-pointer">Headers ({selected.headers.length})</summary>
              <dl className="mt-2 font-mono text-[13px]">
                {selected.headers.map(([name, value]) => <div key={name} className="wrap-anywhere"><dt className="inline font-bold">{name}: </dt><dd className="inline">{value}</dd></div>)}
              </dl>
            </details>
          </Panel>
        )}
      </div>
    </div>
  );
}
