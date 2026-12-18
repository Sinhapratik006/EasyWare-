'use client';

import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { analysePosts, hookTypes, parsePosts, templateIdeas } from '../../creator/hooks';
import { POSTS_KEY, newPost } from '../../creator/posts';
import { postIdeas } from '../../services/creatorAi';
import { AiNote, Field, Panel, addSaved, useAi, useSaved } from './shared';

const count = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  return response.json();
}

const SOURCES = {
  'Hacker News': async (topic, days) => {
    const since = Math.floor(Date.now() / 1000) - days * 86400;
    const params = new URLSearchParams({ query: topic, tags: 'story', numericFilters: `created_at_i>${since},points>5`, hitsPerPage: '50' });
    const { hits } = await getJson(`https://hn.algolia.com/api/v1/search?${params}`);
    return hits.map(hit => ({
      id: hit.objectID, title: hit.title, score: hit.points, comments: hit.num_comments ?? 0,
      url: `https://news.ycombinator.com/item?id=${hit.objectID}`,
    }));
  },
  'DEV Community': async (topic, days) => {
    const tag = topic.toLowerCase().replace(/[^a-z0-9]/g, '');
    const params = new URLSearchParams({ top: String(days), per_page: '50', ...(tag && { tag }) });
    const articles = await getJson(`https://dev.to/api/articles?${params}`);
    return articles.map(article => ({
      id: article.id, title: article.title, score: article.positive_reactions_count, comments: article.comments_count, url: article.url,
    }));
  },
};
const PERIODS = [{ id: '1', label: 'Last day' }, { id: '7', label: 'Last week' }, { id: '30', label: 'Last month' }, { id: '365', label: 'Last year' }];

function saveIdea(title, text = '') {
  if (addSaved(POSTS_KEY, newPost({ title, text }))) toast.success('Saved to your Content Planner');
  else toast.error('Could not save in this browser');
}

const HookTags = ({ names }) => names.map(name => (
  <span key={name} className="inline-block mr-1.5 mt-1 px-1.5 border border-(--border) bg-(--primary-soft) text-[13px] font-bold">{name}</span>
));

function Trending({ topic, setTopic }) {
  const [source, setSource] = useState('Hacker News');
  const [days, setDays] = useState('7');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  const search = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      const found = await SOURCES[source](topic.trim(), Number(days));
      setResults(found.sort((a, b) => b.score - a.score).slice(0, 15));
    } catch (error) {
      toast.error(`Could not load posts from ${source}. ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Panel title="Trending now">
      <form onSubmit={search} className="grid sm:grid-cols-2 lg:grid-cols-[1fr_auto_auto_auto] gap-4 items-end">
        <Field label="Topic" value={topic} onChange={setTopic} placeholder="e.g. productivity" />
        <Field label="Where" value={source} onChange={setSource} options={Object.keys(SOURCES)} />
        <Field label="When" value={days} onChange={setDays} options={PERIODS} />
        <button disabled={loading} className="btn btn-primary">{loading ? 'Loading…' : 'Show trending'}</button>
      </form>
      <p className="mt-3 text-sm text-(--muted)">
        These two sites share live data for free, and they lean toward tech. For X, Instagram, LinkedIn and YouTube, paste posts in the next box.
      </p>
      {results?.length === 0 && <p role="status" className="mt-4 font-bold">No posts found. Try a broader topic or a longer period.</p>}
      {results?.length > 0 && (
        <ol className="mt-4 border-t border-(--border)">
          {results.map(post => (
            <li key={post.id} className="flex items-start justify-between gap-4 py-3 border-b border-(--border)">
              <div className="min-w-0">
                <a href={post.url} target="_blank" rel="noopener noreferrer" className="font-bold wrap-anywhere hover:underline">{post.title}</a>
                <p className="text-sm text-(--muted)">{count.format(post.score)} points, {count.format(post.comments)} comments</p>
                <HookTags names={hookTypes(post.title)} />
              </div>
              <button onClick={() => saveIdea(`My take on: ${post.title}`)} className="btn btn-secondary">Save idea</button>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function AverageTable({ caption, rows }) {
  const top = rows[0].average || 1;
  return (
    <table className="w-full text-sm self-start">
      <caption className="mb-2 text-left text-base font-bold">{caption}</caption>
      <tbody>
        {rows.map(row => (
          <tr key={row.name}>
            <th scope="row" className="py-1 pr-3 text-left font-bold wrap-anywhere">{row.name} ({row.count})</th>
            <td className="w-1/3 py-1"><div className="h-4 border border-(--ink) fill-green" style={{ width: `${Math.max(4, (row.average / top) * 100)}%` }} /></td>
            <td className="py-1 pl-3 text-right">{count.format(row.average)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Competitors({ text, setText, posts, skipped, report }) {
  return (
    <Panel title="Competitor posts">
      <Field label="One post per line: title | views | account" rows={7} value={text} onChange={setText}
        placeholder={'I quit my job to make videos | 1.2M | @creator\n5 editing tricks I use every day | 84K | @creator'}
        hint="Copy titles and view counts from any platform. The account is optional." />
      {skipped.length > 0 && (
        <p role="status" className="mt-3 text-sm font-bold text-(--danger)">
          {skipped.length} {skipped.length === 1 ? 'line has' : 'lines have'} no view count after a “|”. The first one: {skipped[0].slice(0, 60)}
        </p>
      )}
      {report && (
        <div className="mt-5 space-y-6">
          <p className="font-bold">A typical post here gets {count.format(report.typical)} views ({posts.length} read).</p>
          <div className="grid lg:grid-cols-2 gap-6">
            <AverageTable caption="Average views by hook" rows={report.hooks} />
            {report.accounts.length > 0 && <AverageTable caption="Average views by account" rows={report.accounts} />}
          </div>
          <div>
            <h3 className="mb-2 font-bold">Posts that beat the rest</h3>
            {report.winners.length ? (
              <ul className="space-y-3">
                {report.winners.slice(0, 8).map((post, i) => (
                  <li key={i}>
                    <span className="font-bold wrap-anywhere">{post.title}</span>
                    <span className="text-(--muted)"> {post.times.toFixed(1)} times the typical views</span>
                    <div><HookTags names={post.hooks} /></div>
                  </li>
                ))}
              </ul>
            ) : <p className="text-(--muted)">No post stands out yet. Add more posts to compare.</p>}
          </div>
          {posts.length < 10 && <p className="text-sm text-(--muted)">With fewer than 10 posts, treat these averages as a rough guess.</p>}
        </div>
      )}
    </Panel>
  );
}

function Ideas({ topic, setTopic, report }) {
  const [ideas, setIdeas] = useState([]);
  const { busy, run } = useAi();
  const subject = topic.trim();

  return (
    <Panel title="New post ideas">
      <div className="flex flex-wrap items-end gap-3">
        <Field className="flex-1 min-w-56" label="Your topic" value={topic} onChange={setTopic} placeholder="e.g. home workouts" />
        <button onClick={() => setIdeas(templateIdeas(subject, report?.hooks.map(h => h.name)))} disabled={!subject} className="btn btn-primary">Get ideas</button>
        <button onClick={() => run('ideas', async () => setIdeas(await postIdeas(subject, report?.winners.slice(0, 10) ?? [])))}
          disabled={!subject || Boolean(busy)} className="btn btn-secondary">{busy ? 'Thinking…' : 'Get ideas with AI'}</button>
      </div>
      <p className="mt-3 text-sm text-(--muted)">“Get ideas” fills common title shapes, starting with the hooks that work best above. AI writes ideas for your topic.</p>
      {ideas.length > 0 && (
        <ul className="grid sm:grid-cols-2 gap-4 mt-5">
          {ideas.map((idea, i) => (
            <li key={i} className="flex flex-col items-start gap-1 p-3 border border-(--border) bg-(--surface-alt)">
              <p className="font-bold">{idea.title}</p>
              <p className="text-sm text-(--muted)">{idea.hook}</p>
              {idea.why && <p className="text-sm text-(--muted)">Why: {idea.why}</p>}
              <button onClick={() => saveIdea(idea.title, idea.why ? idea.hook : '')} className="mt-auto text-sm font-bold text-(--primary) underline">Save to planner</button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4"><AiNote what="your topic and the best competitor titles" /></div>
    </Panel>
  );
}

export default function ViralResearch() {
  const [topic, setTopic] = useSaved('creator-topic', '');
  const [text, setText] = useSaved('creator-competitors', '');
  const { posts, skipped } = useMemo(() => parsePosts(text), [text]);
  const report = useMemo(() => (posts.length ? analysePosts(posts) : null), [posts]);

  return (
    <div className="space-y-6">
      <Trending topic={topic} setTopic={setTopic} />
      <Competitors text={text} setText={setText} posts={posts} skipped={skipped} report={report} />
      <Ideas topic={topic} setTopic={setTopic} report={report} />
    </div>
  );
}
