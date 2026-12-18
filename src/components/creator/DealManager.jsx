'use client';

import { useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  CURRENCIES, DEFAULT_PROFILE, STAGES, brandSearches, dealTotals, dealsToCsv, emailTemplate, isOverdue, mailtoLink, mediaKitHtml, money, newDeal,
} from '../../creator/deals';
import { dayKey } from '../../creator/posts';
import { brandIdeas, outreachEmail } from '../../services/creatorAi';
import { AiNote, Field, Panel, copyText, download, fileName, useAi, useSaved } from './shared';

const TABS = ['Deals', 'Find brands', 'Media kit'];

function Totals({ deals, currency, today }) {
  const totals = dealTotals(deals, today);
  const tiles = [
    ['In talks', totals.open, 'fill-cyan'],
    ['Owed to you', totals.owed, 'fill-yellow'],
    ['Overdue', totals.overdue, 'fill-pink'],
    ['Paid', totals.paid, 'fill-green'],
  ];
  return (
    <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {tiles.map(([label, value, color]) => (
        <div key={label} className={`panel p-4 ${color}`}>
          <dt className="font-bold">{label}</dt>
          <dd className="display text-2xl sm:text-3xl wrap-anywhere">{money(value, currency)}</dd>
        </div>
      ))}
    </dl>
  );
}

function DealEditor({ deal, profile, onChange, onRemove, onClose }) {
  const [email, setEmail] = useState('');
  const { busy, run } = useAi();
  const noBrand = !deal.brand.trim();

  return (
    <Panel title={deal.brand || 'New deal'} actions={<button onClick={onClose} className="btn btn-secondary">Close</button>}>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Field label="Brand" value={deal.brand} onChange={brand => onChange({ brand })} />
        <Field label="Contact name" value={deal.contact} onChange={contact => onChange({ contact })} />
        <Field label="Contact email" type="email" value={deal.email} onChange={value => onChange({ email: value })} />
        <Field label={`Value (${profile.currency})`} type="number" min="0" value={deal.value} onChange={value => onChange({ value })} />
        <Field label="Stage" value={deal.stage} onChange={stage => onChange({ stage })} options={STAGES} />
        <Field label="Payment due" type="date" value={deal.due} onChange={due => onChange({ due })} />
      </div>
      <Field className="mt-4" label="Content idea or notes" rows={2} value={deal.notes} onChange={notes => onChange({ notes })} />

      <div className="flex flex-wrap gap-2 mt-5">
        <button onClick={() => setEmail(emailTemplate(profile, deal))} disabled={noBrand} className="btn btn-primary">Write outreach email</button>
        <button onClick={() => run('email', async () => setEmail((await outreachEmail(profile, deal)).trim()))} disabled={noBrand || Boolean(busy)} className="btn btn-secondary">
          {busy ? 'Writing…' : 'Write with AI'}
        </button>
        <button onClick={onRemove} className="btn btn-text text-(--danger)">Delete deal</button>
      </div>
      {email && (
        <>
          <Field className="mt-4" label="Email" rows={12} value={email} onChange={setEmail} />
          <div className="flex flex-wrap gap-2 mt-3">
            <a href={mailtoLink(deal.email, email)} className="btn btn-secondary">Open in my email app</a>
            <button onClick={() => copyText(email)} className="btn btn-secondary">Copy email</button>
          </div>
        </>
      )}
      <div className="mt-4"><AiNote what="your media kit details, the brand, the contact name and the notes" /></div>
    </Panel>
  );
}

function DealTable({ deals, currency, today, onOpen }) {
  if (!deals.length) return <p className="panel p-5">No deals yet. Add one, or open “Find brands” to see who to contact.</p>;
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-160 text-left">
        <thead className="fill-cyan">
          <tr>
            {['Brand', 'Stage', 'Value', 'Payment due'].map(h => <th key={h} scope="col" className="px-4 py-2 border-b border-(--ink)">{h}</th>)}
            <th scope="col" className="border-b border-(--ink)"><span className="sr-only">Edit</span></th>
          </tr>
        </thead>
        <tbody>
          {deals.map(deal => (
            <tr key={deal.id} className="border-b border-(--border) last:border-b-0">
              <th scope="row" className="px-4 py-2.5 wrap-anywhere">{deal.brand || 'Untitled'}</th>
              <td className="px-4 py-2.5">{deal.stage}</td>
              <td className="px-4 py-2.5">{deal.value === '' ? 'Not set' : money(Number(deal.value), currency)}</td>
              <td className="px-4 py-2.5">
                {deal.due || 'Not set'}
                {isOverdue(deal, today) && <span className="ml-2 font-bold text-(--danger)">Overdue</span>}
              </td>
              <td className="px-4 py-2.5 text-right">
                <button onClick={() => onOpen(deal.id)} aria-label={`Edit ${deal.brand || 'deal'}`} className="font-bold text-(--primary) underline">Edit</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FindBrands({ profile, setProfile, onAdd }) {
  const [ideas, setIdeas] = useState([]);
  const { busy, run } = useAi();
  const niche = profile.niche.trim();

  return (
    <Panel title="Find brands">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Your niche" value={profile.niche} onChange={value => setProfile({ ...profile, niche: value })} placeholder="e.g. budget travel" />
        <Field label="Your audience" value={profile.audience} onChange={audience => setProfile({ ...profile, audience })} placeholder="e.g. students in India, 18 to 24" />
      </div>
      <button onClick={() => run('brands', async () => setIdeas(await brandIdeas(profile)))} disabled={!niche || Boolean(busy)} className="btn btn-primary mt-4">
        {busy ? 'Thinking…' : 'Suggest brands with AI'}
      </button>
      {ideas.length > 0 && (
        <>
          <p className="mt-4 text-sm font-bold">These are AI suggestions, not open offers. Check each brand before you write to it.</p>
          <ul className="grid sm:grid-cols-2 gap-4 mt-3">
            {ideas.map(idea => (
              <li key={idea.brand} className="flex flex-col items-start gap-1 p-3 border border-(--border) bg-(--surface-alt)">
                <p className="font-bold">{idea.brand}</p>
                <p className="text-sm">{idea.why}</p>
                <p className="text-sm text-(--muted)">Pitch: {idea.angle}</p>
                <button onClick={() => onAdd(idea)} className="mt-auto text-sm font-bold text-(--primary) underline">Add to my deals</button>
              </li>
            ))}
          </ul>
        </>
      )}
      {niche && (
        <div className="mt-6">
          <h3 className="mb-2 font-bold">Search Google for open programs</h3>
          <ul className="space-y-1.5">
            {brandSearches(niche).map(({ query, url }) => (
              <li key={query}><a href={url} target="_blank" rel="noopener noreferrer" className="text-(--primary) underline wrap-anywhere">{query}</a></li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4"><AiNote what="your niche and audience" /></div>
    </Panel>
  );
}

function MediaKit({ profile, setProfile }) {
  const frame = useRef(null);
  const html = useMemo(() => mediaKitHtml(profile), [profile]);
  const set = key => value => setProfile({ ...profile, [key]: value });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <Panel title="Your details">
        <div className="space-y-4">
          <Field label="Name" value={profile.name} onChange={set('name')} />
          <Field label="Niche" value={profile.niche} onChange={set('niche')} />
          <Field label="About you" rows={3} value={profile.bio} onChange={set('bio')} />
          <Field label="Audience" value={profile.audience} onChange={set('audience')} placeholder="e.g. students in India, 18 to 24" />
          <Field label="Channels, one per line" rows={3} value={profile.channels} onChange={set('channels')}
            placeholder="YouTube | 25K subscribers | 8K average views" hint="Use | between columns." />
          <Field label="What you offer, one per line" rows={3} value={profile.services} onChange={set('services')} placeholder="One 60-second video mention" />
          <Field label="Contact email" type="email" value={profile.email} onChange={set('email')} />
          <Field label="Currency for deals" value={profile.currency} onChange={set('currency')} options={CURRENCIES} />
        </div>
      </Panel>
      <div className="min-w-0 space-y-4">
        {/* Scripts cannot run in the preview. Same-origin access is only for printing it. */}
        <iframe ref={frame} title="Media kit preview" srcDoc={html} sandbox="allow-same-origin allow-modals" className="panel w-full h-160" />
        <div className="flex flex-wrap gap-3">
          <button onClick={() => frame.current.contentWindow.print()} className="btn btn-primary">Print or save as PDF</button>
          <button onClick={() => download(html, `${fileName(profile.name || 'creator')}-media-kit.html`, 'text/html')} className="btn btn-secondary">Download web page</button>
        </div>
      </div>
    </div>
  );
}

export default function DealManager() {
  const [deals, setDeals] = useSaved('creator-deals', []);
  const [profile, setProfile] = useSaved('creator-profile', DEFAULT_PROFILE);
  const [tab, setTab] = useState('Deals');
  const [openId, setOpenId] = useState(null);

  const today = dayKey(new Date());
  const open = deals.find(deal => deal.id === openId);

  const add = fields => {
    const deal = newDeal(fields);
    setDeals([...deals, deal]);
    return deal;
  };
  const remove = () => {
    if (!confirm('Delete this deal?')) return;
    setDeals(deals.filter(deal => deal.id !== openId));
    setOpenId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        {TABS.map(name => (
          <button key={name} onClick={() => setTab(name)} aria-pressed={tab === name} className={`btn ${tab === name ? 'btn-primary' : 'btn-secondary'}`}>{name}</button>
        ))}
      </div>

      {tab === 'Deals' && (
        <>
          <Totals deals={deals} currency={profile.currency} today={today} />
          <div className="flex flex-wrap gap-3">
            <button onClick={() => setOpenId(add().id)} className="btn btn-primary">Add deal</button>
            <button onClick={() => download(`\uFEFF${dealsToCsv(deals)}`, 'sponsor-deals.csv', 'text/csv')} disabled={!deals.length} className="btn btn-secondary">Download CSV</button>
          </div>
          {open && (
            <DealEditor key={open.id} deal={open} profile={profile} onClose={() => setOpenId(null)} onRemove={remove}
              onChange={fields => setDeals(deals.map(deal => (deal.id === open.id ? { ...deal, ...fields } : deal)))} />
          )}
          <DealTable deals={deals} currency={profile.currency} today={today} onOpen={setOpenId} />
        </>
      )}
      {tab === 'Find brands' && (
        <FindBrands profile={profile} setProfile={setProfile}
          onAdd={idea => { add({ brand: idea.brand, notes: idea.angle }); toast.success(`${idea.brand} added to your deals`); }} />
      )}
      {tab === 'Media kit' && <MediaKit profile={profile} setProfile={setProfile} />}
    </div>
  );
}
