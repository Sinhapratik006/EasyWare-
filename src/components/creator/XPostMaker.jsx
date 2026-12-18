'use client';

import toast from 'react-hot-toast';
import { PLATFORMS, POSTS_KEY, newPost, postLength } from '../../creator/posts';
import { findNiches, xPosts } from '../../services/creatorAi';
import { AiNote, Field, Panel, addSaved, copyText, useAi, useSaved } from './shared';

const GOALS = ['Grow followers', 'Start conversations', 'Teach something', 'Promote my work'];
const TONES = ['Match my posts', 'Casual', 'Professional', 'Funny', 'Bold'];
const COUNTS = ['3', '5', '10'];
const EMPTY_PROFILE = { bio: '', samples: '', interests: '' };
const EMPTY_BRIEF = { niche: '', audience: '', topic: '', goal: GOALS[0], tone: TONES[0], count: '5' };

const { limit: LIMIT, open: openOnX } = PLATFORMS.X;

function NicheFinder({ profile, setProfile, chosen, onChoose }) {
  const [niches, setNiches] = useSaved('x-niches', []);
  const { busy, run } = useAi();
  const set = key => value => setProfile({ ...profile, [key]: value });
  const empty = !Object.values(profile).some(value => value.trim());

  const find = () => run('niches', async () => {
    const found = await findNiches(profile);
    setNiches(found);
    if (!found.length) toast.error('No niche was found. Add more posts or interests.');
  });

  return (
    <Panel title="1. Find your niche">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Your X bio" value={profile.bio} onChange={set('bio')} placeholder="e.g. Nurse who codes at night" />
        <Field label="Interests and skills" value={profile.interests} onChange={set('interests')} placeholder="e.g. health apps, Python, running" />
      </div>
      <Field className="mt-4" label="Your recent posts" rows={8} value={profile.samples} onChange={set('samples')}
        hint="Paste 10 or more for a better match. Easyware cannot read your X account. New account? Fill in the interests instead." />
      <button onClick={find} disabled={empty || Boolean(busy)} className="btn btn-primary mt-4">{busy ? 'Reading…' : 'Find my niche with AI'}</button>

      {niches.length > 0 && (
        <ul className="grid lg:grid-cols-3 gap-4 mt-5">
          {niches.map(niche => (
            <li key={niche.name} className="flex flex-col items-start gap-2 p-3 border border-(--border) bg-(--surface-alt)">
              <h3 className="text-lg font-bold">{niche.name}</h3>
              <p className="text-sm">For {niche.audience}</p>
              <p className="text-sm text-(--muted)">{niche.why}</p>
              <p className="text-sm font-bold">Post about:</p>
              <ul className="pl-5 list-disc text-sm">{niche.topics.map(topic => <li key={topic}>{topic}</li>)}</ul>
              <button onClick={() => onChoose(niche)} aria-pressed={niche.name === chosen} className="btn btn-secondary mt-auto">
                {niche.name === chosen ? 'Using this niche' : 'Use this niche'}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4"><AiNote what="your bio, interests and pasted posts" /></div>
    </Panel>
  );
}

function Draft({ post, number, onChange }) {
  const length = postLength(post);
  const tooLong = length > LIMIT;

  const savePost = () => {
    if (!addSaved(POSTS_KEY, newPost({ title: post.title, text: post.text, status: 'Draft' }))) {
      toast.error('Could not save in this browser');
      return;
    }
    onChange({ saved: true });
    toast.success('Saved to your Content Planner');
  };

  return (
    <li className="p-3 border border-(--border) bg-(--surface-alt)">
      <Field label={`Post ${number}: ${post.title}`} rows={5} value={post.text} onChange={text => onChange({ text, saved: false })} />
      <p className={`mt-1 text-sm font-bold ${tooLong ? 'text-(--danger)' : 'text-(--muted)'}`}>
        {length} of {LIMIT} characters{tooLong && ', too long'}
      </p>
      <div className="flex flex-wrap gap-2 mt-3">
        <a href={openOnX(post.text)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">Open in X</a>
        <button onClick={() => copyText(post.text)} className="btn btn-secondary">Copy</button>
        <button onClick={savePost} disabled={post.saved} className="btn btn-secondary">{post.saved ? 'Saved' : 'Save to planner'}</button>
      </div>
    </li>
  );
}

function PostMaker({ brief, setBrief, samples }) {
  const [posts, setPosts] = useSaved('x-drafts', []);
  const { busy, run } = useAi();
  const set = key => value => setBrief({ ...brief, [key]: value });

  const write = () => run('posts', async () => {
    const written = await xPosts(brief, samples, LIMIT);
    setPosts(written.map(({ title, text }) => newPost({ title, text: text.trim() })));
  });

  return (
    <Panel title="2. Make posts">
      <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <Field className="lg:col-span-3" label="Niche" value={brief.niche} onChange={set('niche')} placeholder="Choose one above or type your own" />
        <Field className="lg:col-span-3" label="Audience (optional)" value={brief.audience} onChange={set('audience')} />
        <Field className="sm:col-span-2 lg:col-span-6" label="Topic or notes (optional)" rows={3} value={brief.topic} onChange={set('topic')}
          hint="Add real facts, numbers or stories here. The AI is told not to make them up." />
        <Field className="lg:col-span-2" label="Goal" value={brief.goal} onChange={set('goal')} options={GOALS} />
        <Field className="lg:col-span-2" label="Tone" value={brief.tone} onChange={set('tone')} options={TONES} />
        <Field className="lg:col-span-2" label="How many" value={brief.count} onChange={set('count')} options={COUNTS} />
      </div>
      <button onClick={write} disabled={!brief.niche.trim() || Boolean(busy)} className="btn btn-primary mt-4">{busy ? 'Writing…' : 'Write posts with AI'}</button>
      {posts.length > 0 && (
        <>
          <p className="mt-4 text-sm text-(--muted)">Check each post before you use it. Writing again replaces this list, so save the ones you like.</p>
          <ul className="grid lg:grid-cols-2 gap-4 mt-3">
            {posts.map((post, i) => (
              <Draft key={post.id} post={post} number={i + 1}
                onChange={fields => setPosts(current => current.map(p => (p.id === post.id ? { ...p, ...fields } : p)))} />
            ))}
          </ul>
        </>
      )}
      <div className="mt-4"><AiNote what="these details and your pasted posts" /></div>
    </Panel>
  );
}

export default function XPostMaker() {
  const [profile, setProfile] = useSaved('x-profile', EMPTY_PROFILE);
  const [brief, setBrief] = useSaved('x-brief', EMPTY_BRIEF);

  return (
    <div className="space-y-6">
      <NicheFinder profile={profile} setProfile={setProfile} chosen={brief.niche}
        onChoose={({ name, audience }) => {
          setBrief({ ...brief, niche: name, audience });
          toast.success('Niche added to the post maker below');
        }} />
      <PostMaker brief={brief} setBrief={setBrief} samples={profile.samples} />
    </div>
  );
}
