'use client';

import { useState } from 'react';
import { PLATFORMS, POSTS_KEY, STATUSES, dayKey, monthDays, newPost, postLength, toCalendarFile } from '../../creator/posts';
import { draftPost } from '../../services/creatorAi';
import { AiNote, Field, Panel, copyText, download, useAi, useSaved } from './shared';

const STATUS_COLORS = { Idea: 'fill-yellow', Draft: 'fill-orange', Scheduled: 'fill-cyan', Posted: 'fill-green' };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const ALL = 'All platforms';

const formatDate = date => new Date(date).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const isLate = post => post.status === 'Scheduled' && post.date && new Date(post.date) < new Date();

function Editor({ post, onChange, onRemove, onClose, onCopyTo }) {
  const { busy, run } = useAi();
  const platform = PLATFORMS[post.platform];
  const length = postLength(post);

  const draft = () => run('draft', async () => {
    const text = (await draftPost(post, platform.limit)).trim();
    onChange({ text, status: post.status === 'Idea' ? 'Draft' : post.status });
  });

  return (
    <Panel title="Edit post" actions={<button onClick={onClose} className="btn btn-secondary">Close</button>}>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Field className="sm:col-span-2 lg:col-span-4" label="Idea or title" value={post.title} onChange={title => onChange({ title })} placeholder="What is this post about?" />
        <Field label="Platform" value={post.platform} onChange={value => onChange({ platform: value })} options={Object.keys(PLATFORMS)} />
        <Field label="Status" value={post.status} onChange={status => onChange({ status })} options={STATUSES} />
        <Field className="sm:col-span-2" label="Date and time" type="datetime-local" value={post.date}
          onChange={date => onChange({ date, status: date && post.status !== 'Posted' ? 'Scheduled' : post.status })} />
      </div>
      <Field className="mt-4" label="Post text" rows={7} value={post.text} onChange={text => onChange({ text })} />
      <p className={`mt-1 text-sm font-bold ${length > platform.limit ? 'text-(--danger)' : 'text-(--muted)'}`}>
        {length} of {platform.limit} characters{length > platform.limit && ', too long'}
      </p>
      <div className="flex flex-wrap gap-2 mt-4">
        <button onClick={draft} disabled={!post.title.trim() || Boolean(busy)} className="btn btn-primary">{busy ? 'Writing…' : 'Write with AI'}</button>
        <button onClick={() => copyText(post.text)} disabled={!post.text} className="btn btn-secondary">Copy text</button>
        <a href={platform.open(post.text)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">Open {post.platform}</a>
        <button onClick={() => onCopyTo(Object.keys(PLATFORMS).filter(name => name !== post.platform))} className="btn btn-secondary">Copy to other platforms</button>
        <button onClick={onRemove} className="btn btn-text text-(--danger)">Delete</button>
      </div>
      <div className="mt-4"><AiNote what="the title and text of this post" /></div>
    </Panel>
  );
}

function Board({ posts, onOpen }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 items-start">
      {STATUSES.map(status => {
        const list = posts.filter(post => post.status === status).sort((a, b) => (a.date || '~').localeCompare(b.date || '~'));
        return (
          <section key={status} aria-label={status} className="panel">
            <h2 className={`display px-3 py-2 border-b border-(--ink) text-xl ${STATUS_COLORS[status]}`}>{status} ({list.length})</h2>
            <div className="p-3 space-y-3">
              {list.map(post => (
                <button key={post.id} onClick={() => onOpen(post.id)} className="block w-full p-3 border border-(--border) text-left hover:bg-(--primary-soft)">
                  <span className="block font-bold wrap-anywhere">{post.title || 'Untitled'}</span>
                  <span className="block text-sm text-(--muted)">{post.platform}{post.date && `, ${formatDate(post.date)}`}</span>
                  {isLate(post) && <span className="block text-sm font-bold text-(--danger)">Time to post this</span>}
                </button>
              ))}
              {!list.length && <p className="text-sm text-(--muted)">Nothing here yet.</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function Calendar({ posts, onOpen }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const move = by => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  const today = dayKey(new Date());

  return (
    <Panel title={month.toLocaleString(undefined, { month: 'long', year: 'numeric' })} actions={(
      <>
        <button onClick={() => move(-1)} className="btn btn-secondary">Previous</button>
        <button onClick={() => move(1)} className="btn btn-secondary">Next</button>
      </>
    )}>
      <div className="overflow-x-auto">
        <div className="grid grid-cols-7 min-w-160 border-t border-l border-(--border)">
          {WEEKDAYS.map(day => <p key={day} className="px-2 py-1 border-r border-b border-(--border) bg-(--surface-alt) font-bold">{day}</p>)}
          {monthDays(month.getFullYear(), month.getMonth()).map(day => {
            const key = dayKey(day);
            return (
              <div key={key} className="min-h-24 min-w-0 p-1.5 border-r border-b border-(--border)">
                <p className={`text-sm ${day.getMonth() === month.getMonth() ? 'font-bold' : 'text-(--muted)'}`}>
                  <span className={key === today ? 'px-1.5 py-0.5 fill-yellow' : ''}>{day.getDate()}</span>
                </p>
                {posts.filter(post => post.date.startsWith(key)).map(post => (
                  <button key={post.id} onClick={() => onOpen(post.id)} title={post.title}
                    className={`block w-full mt-1 px-1 truncate text-left text-[13px] font-bold ${STATUS_COLORS[post.status]}`}>
                    {post.platform}: {post.title || 'Untitled'}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </Panel>
  );
}

export default function ContentPlanner() {
  const [posts, setPosts] = useSaved(POSTS_KEY, []);
  const [openId, setOpenId] = useState(null);
  const [view, setView] = useState('Board');
  const [platform, setPlatform] = useState(ALL);

  const open = posts.find(post => post.id === openId);
  const shown = platform === ALL ? posts : posts.filter(post => post.platform === platform);
  const scheduled = posts.filter(post => post.status === 'Scheduled' && post.date);

  const add = () => {
    const post = newPost(platform === ALL ? {} : { platform });
    setPosts([...posts, post]);
    setOpenId(post.id);
  };
  const openPost = id => {
    setOpenId(id);
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const remove = () => {
    if (!confirm('Delete this post?')) return;
    setPosts(posts.filter(post => post.id !== openId));
    setOpenId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <button onClick={add} className="btn btn-primary">New post</button>
        <Field label="Show" value={platform} onChange={setPlatform} options={[ALL, ...Object.keys(PLATFORMS)]} />
        <Field label="View" value={view} onChange={setView} options={['Board', 'Calendar']} />
        <button onClick={() => download(toCalendarFile(scheduled), 'posting-schedule.ics', 'text/calendar')} disabled={!scheduled.length} className="btn btn-secondary">
          Get calendar reminders
        </button>
      </div>
      <p className="font-bold">Easyware does not post for you. Add the reminders to your calendar, then open the platform from here when it is time.</p>

      {open && (
        <Editor key={open.id} post={open} onClose={() => setOpenId(null)} onRemove={remove}
          onChange={fields => setPosts(current => current.map(post => (post.id === open.id ? { ...post, ...fields } : post)))}
          onCopyTo={names => setPosts([...posts, ...names.map(name => newPost({ title: open.title, text: open.text, platform: name, status: 'Draft' }))])} />
      )}
      {view === 'Board' ? <Board posts={shown} onOpen={openPost} /> : <Calendar posts={shown} onOpen={openPost} />}
    </div>
  );
}
