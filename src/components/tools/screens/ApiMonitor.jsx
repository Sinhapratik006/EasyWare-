'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { Field, Panel, useSaved } from '../../creator/shared';

const KEEP = 60;
const EVERY = [{ id: '15', label: 'Every 15 seconds' }, { id: '60', label: 'Every minute' }, { id: '300', label: 'Every 5 minutes' }];

// Tries a normal request first. If the server blocks browser calls, a "no-cors" request still shows whether it answers.
async function check(url) {
  const started = performance.now();
  const done = result => ({ at: Date.now(), ms: Math.round(performance.now() - started), ...result });
  try {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    return done({ up: response.status < 500, status: response.status });
  } catch (e) {
    if (e.name === 'TimeoutError') return done({ up: false });
  }
  const retried = performance.now();
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(15000) });
    return { at: Date.now(), ms: Math.round(performance.now() - retried), up: true };
  } catch {
    return done({ up: false });
  }
}

function Service({ service, onRemove }) {
  const { url, checks } = service;
  const last = checks.at(-1);
  const good = checks.filter(c => c.up);
  const slowest = Math.max(1, ...good.map(c => c.ms));

  return (
    <li className="panel p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 font-bold wrap-anywhere">{url}</p>
        <p className={`px-2 border border-(--ink) font-bold ${!last ? 'fill-yellow' : last.up ? 'fill-green' : 'fill-pink'}`}>
          {!last ? 'Checking' : last.up ? `Up${last.status ? `, status ${last.status}` : ''}` : `Down${last.status ? `, status ${last.status}` : ''}`}
        </p>
      </div>
      {checks.length > 0 && (
        <>
          <p className="mt-2 text-sm">
            Up for {Math.round((good.length / checks.length) * 100)}% of the last {checks.length} checks.
            {good.length > 0 && ` Average answer: ${Math.round(good.reduce((sum, c) => sum + c.ms, 0) / good.length)} ms.`}
          </p>
          <div role="img" aria-label="Answer time of recent checks. Red means no answer." className="flex items-end gap-0.5 h-14 mt-3 border-b border-(--border)">
            {checks.map(c => (
              <div key={c.at} title={`${new Date(c.at).toLocaleTimeString()}: ${c.up ? `${c.ms} ms` : 'down'}`} className="flex-1 max-w-3"
                style={{ height: c.up ? `${Math.max(8, (c.ms / slowest) * 100)}%` : '100%', background: c.up ? '#4fc3f7' : 'var(--action)' }} />
            ))}
          </div>
        </>
      )}
      <button onClick={onRemove} className="mt-3 text-sm font-bold text-(--danger) hover:underline">Remove</button>
    </li>
  );
}

export default function ApiMonitor() {
  const [services, setServices] = useSaved('api-monitor', []);
  const [every, setEvery] = useSaved('api-monitor-every', '60');
  const [url, setUrl] = useState('');
  const [error, setError] = useState(null);

  const run = async urls => {
    await Promise.all(urls.map(async target => {
      const result = await check(target);
      setServices(list => list.map(s => (s.url === target ? { ...s, checks: [...s.checks, result].slice(-KEEP) } : s)));
    }));
  };
  const runAll = useEffectEvent(() => run(services.map(s => s.url)));

  useEffect(() => {
    runAll();
    const timer = setInterval(runAll, Number(every) * 1000);
    return () => clearInterval(timer);
  }, [every]);

  const add = e => {
    e.preventDefault();
    if (!URL.canParse(url) || !/^https?:/.test(url)) return setError('Enter a full address, starting with https://');
    if (services.some(s => s.url === url)) return setError('That address is already on the list.');
    setError(null);
    setServices([...services, { url, checks: [] }]);
    setUrl('');
    run([url]);
  };

  return (
    <div className="space-y-6">
      <Panel>
        <form onSubmit={add} className="flex flex-wrap items-end gap-3">
          <Field className="flex-1 min-w-64" label="API address" value={url} onChange={setUrl} placeholder="https://api.example.com/health" aria-invalid={Boolean(error)} />
          <button className="btn btn-primary">Add</button>
          <Field label="Check" value={every} onChange={setEvery} options={EVERY} />
        </form>
        {error && <p role="alert" className="mt-2 font-bold text-(--danger)">{error}</p>}
        <p className="mt-4 text-sm text-(--muted)">
          Checks come from your browser and run only while this page is open, so it cannot warn you when the page is closed. If an API blocks browser calls, you see that it answers but not its status.
        </p>
      </Panel>
      {services.length > 0 && (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {services.map(s => <Service key={s.url} service={s} onRemove={() => setServices(services.filter(x => x.url !== s.url))} />)}
        </ul>
      )}
    </div>
  );
}
