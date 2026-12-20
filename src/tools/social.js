import { parseCount, templateIdeas } from '../creator/hooks.js';
import { clipCaptions, parseTranscript, toSrt } from '../creator/transcript.js';
import { parseCSV } from './data.js';
import { area, ask, check, compact, number, num, round, select, splitRows, text } from './helpers.js';

const SAMPLE_POSTS = 'Date,Post text,Impressions,Likes,Replies,Reposts,New follows\n2026-01-05,I quit my job today,12000,640,88,120,45\n2026-01-06,5 tools I use,3400,90,12,15,4\n2026-01-08,Good morning,800,12,3,0,0';
const COLUMNS = {
  text: /^(post text|tweet text|text|title|caption|content|post)$/i, date: /^(date|time|created.*|posted.*)$/i, views: /impression|views|reach/i, total: /^engagements?$/i,
};
const ACTIONS = /^(likes?|favorites|repl(y|ies)|comments?|reposts?|retweets?|shares?|bookmarks|saves)$/i;

function analysePosts(source) {
  const [head, ...body] = parseCSV(source).map(row => row.map(cell => cell.trim()));
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, pattern]) => [key, head.findIndex(h => pattern.test(h))]));
  if (at.views < 0) throw new Error(`No column for impressions or views was found. The columns are: ${head.join(', ')}`);
  const actions = head.flatMap((h, i) => (ACTIONS.test(h) ? [i] : []));
  const follows = head.findIndex(h => /follow/i.test(h));
  const value = cell => parseCount(cell ?? '') || 0;
  const posts = body.map(row => {
    const views = value(row[at.views]);
    const engaged = at.total >= 0 ? value(row[at.total]) : actions.reduce((sum, i) => sum + value(row[i]), 0);
    return { text: row[at.text] || 'Untitled', date: new Date(row[at.date] ?? ''), views, engaged, rate: views ? (engaged / views) * 100 : 0, follows: value(row[follows]) };
  });
  if (!posts.length) throw new Error('There are no posts under the header row.');
  const views = posts.reduce((s, p) => s + p.views, 0);
  const engaged = posts.reduce((s, p) => s + p.engaged, 0);
  const days = new Map();
  for (const post of posts.filter(p => !Number.isNaN(p.date.getTime()))) {
    const day = post.date.toLocaleDateString('en', { weekday: 'long' });
    days.set(day, [...(days.get(day) ?? []), post.views]);
  }
  const bestDay = [...days].map(([day, v]) => [day, v.reduce((a, b) => a + b, 0) / v.length, v.length]).sort((a, b) => b[1] - a[1])[0];
  return {
    rows: [
      ['Posts', String(posts.length)], ['Impressions', compact(views)], ['Engagement rate', `${round(views ? (engaged / views) * 100 : 0)}%`],
      ...(follows >= 0 ? [['New followers', compact(posts.reduce((s, p) => s + p.follows, 0))]] : []),
      ...(bestDay ? [['Best day by average impressions', `${bestDay[0]} (${compact(bestDay[1])}, from ${bestDay[2]} ${bestDay[2] === 1 ? 'post' : 'posts'})`]] : []),
    ],
    table: { head: ['Top posts', 'Impressions', 'Engagements', 'Rate'], rows: [...posts].sort((a, b) => b.views - a.views).slice(0, 15).map(p => [p.text.slice(0, 120), compact(p.views), compact(p.engaged), `${round(p.rate)}%`]) },
  };
}

// Splits at sentence ends, then at words, and leaves room for the "12/34" counter.
export function splitThread(source, limit, numbered) {
  const room = limit - (numbered ? 7 : 0);
  const posts = [];
  let current = '';
  const flush = () => { if (current) posts.push(current); current = ''; };
  for (const paragraph of source.split(/\n\s*\n/)) {
    for (const sentence of paragraph.trim().replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? []) {
      const pieces = sentence.trim().length <= room ? [sentence.trim()] : sentence.trim().split(' ');
      for (const piece of pieces) {
        const parts = piece.length <= room ? [piece] : piece.match(new RegExp(`.{1,${room}}`, 'gu'));
        for (const part of parts) {
          if (current && current.length + 1 + part.length > room) flush();
          current = current ? `${current} ${part}` : part;
        }
      }
    }
  }
  flush();
  return numbered ? posts.map((post, i) => `${post} ${i + 1}/${posts.length}`) : posts;
}

const FORMATS = [['x', 'X thread'], ['linkedin', 'LinkedIn post'], ['carousel', 'Instagram carousel, slide by slide'], ['short', 'Three short video scripts'], ['newsletter', 'Newsletter'], ['youtube', 'YouTube title, description and chapters'], ['quotes', 'Five quote posts']];

function voiceStats(source) {
  const sentences = source.match(/[^.!?\n]+[.!?]*/g)?.filter(s => s.trim()) ?? [];
  const all = source.toLowerCase().match(/[\p{L}']+/gu) ?? [];
  if (all.length < 20) throw new Error('Paste a few posts, at least 20 words.');
  const counts = new Map();
  for (const word of all) if (word.length > 4) counts.set(word, (counts.get(word) ?? 0) + 1);
  const share = pattern => `${Math.round((sentences.filter(s => pattern.test(s)).length / sentences.length) * 100)}% of sentences`;
  return {
    rows: [
      ['Words per sentence', round(all.length / sentences.length, 1)], ['Questions', share(/\?/)], ['Exclamation marks', share(/!/)],
      ['Talks about “I” or “we”', share(/\b(i|i'm|i've|my|we|our)\b/i)], ['Talks to “you”', share(/\b(you|your)\b/i)],
      ['Emoji', String((source.match(/\p{Extended_Pictographic}/gu) ?? []).length)],
      ['Favorite words', [...counts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w, n]) => `${w} (${n})`).join(', ') || 'None repeated'],
    ],
  };
}

function competitorGrowth(source) {
  const rows = splitRows(source, 3).map(([date, account, followers, posts]) => ({ date, account, followers: parseCount(followers), posts: parseCount(posts ?? '') }));
  const bad = rows.find(r => Number.isNaN(r.followers) || Number.isNaN(Date.parse(r.date)));
  if (bad) throw new Error(`Check this line: ${bad.date} | ${bad.account}. It needs a date such as 2026-01-31 and a follower count.`);
  const accounts = Map.groupBy ? Map.groupBy(rows, r => r.account) : rows.reduce((m, r) => m.set(r.account, [...(m.get(r.account) ?? []), r]), new Map());
  const table = [...accounts].map(([account, list]) => {
    const sorted = list.toSorted((a, b) => Date.parse(a.date) - Date.parse(b.date));
    const [first, last] = [sorted[0], sorted.at(-1)];
    const days = (Date.parse(last.date) - Date.parse(first.date)) / 864e5;
    const gained = last.followers - first.followers;
    const posts = last.posts - first.posts;
    return { perDay: days ? gained / days : -Infinity, row: [account, compact(last.followers), days ? `${gained >= 0 ? '+' : ''}${compact(gained)} (${round((gained / (first.followers || 1)) * 100, 1)}%)` : 'Add a second date', days ? round(gained / days, 1) : '', days && !Number.isNaN(posts) ? round((posts / days) * 7, 1) : ''] };
  });
  return { table: { head: ['Account', 'Followers', 'Growth', 'Followers per day', 'Posts per week'], rows: table.sort((a, b) => b.perDay - a.perDay).map(t => t.row) } };
}

export default [
  {
    id: 'post-analytics', name: 'Tweet analytics', desc: 'Read an X analytics export: impressions, engagement and best posts',
    inputs: [area('csv', 'CSV from X analytics, or any post export', SAMPLE_POSTS, 14, { open: '.csv' })], run: ({ csv }) => analysePosts(csv),
  },
  {
    id: 'hook-generator', name: 'Hook generator', desc: 'Get opening lines that make people stop scrolling', sends: 'the topic and audience', askLabel: 'Write hooks with AI',
    inputs: [text('topic', 'Topic', 'morning routines'), text('audience', 'Audience (optional)', '', 'e.g. new parents'), select('platform', 'For', ['Short video', 'X post', 'LinkedIn post', 'YouTube title'])],
    run: ({ topic }) => {
      if (!topic.trim()) throw new Error('Enter a topic.');
      return { rows: templateIdeas(topic.trim()).map(({ title, hook }) => [hook, title]) };
    },
    ask: ({ topic, audience, platform }) => ask(`Write 10 different opening lines for a ${platform} on this topic, one per line. Mix questions, bold claims, stories and numbers. Keep them honest: use [number] where a real figure is needed. Return only the lines.`, { topic, audience }),
  },
  {
    id: 'thread-converter', name: 'Thread converter', desc: 'Turn an article or transcript into an X thread', sends: 'the text', askLabel: 'Write a thread with AI',
    inputs: [area('source', 'Article or transcript', 'Most people plan their week on Sunday night. I plan mine on Friday. The work is still fresh, so the plan is honest.\n\nIt takes ten minutes. I list what is open, choose three things that matter, and drop the rest.', 14), num('limit', 'Characters per post', 280), check('numbered', 'Number the posts', true)],
    run: ({ source, limit, numbered }) => {
      const posts = splitThread(source, number(limit, 'Characters per post', { min: 50, max: 25000, integer: true }), numbered);
      if (!posts.length) throw new Error('Paste some text.');
      return { rows: posts.map((post, i) => [`Post ${i + 1}, ${post.length} characters`, post]) };
    },
    ask: ({ source, limit }) => ask(`Turn this into an X thread of 5 to 10 posts. Each post is under ${limit} characters and makes one point. The first must work alone as a hook. Use only facts from the text. Separate posts with a blank line.`, { source }),
  },
  { id: 'media-downloader', name: 'Media downloader', desc: 'Save videos and photos from X, Instagram and Pinterest links', screen: true },
  { id: 'video-to-mp3', name: 'Video to MP3', desc: 'Take the sound out of a video file and save it as an MP3', screen: true },
  { id: 'meme-factory', name: 'Meme factory', desc: 'Make meme cards from your own pictures', href: '/creator/studio?type=meme' },
  {
    id: 'subtitle-studio', name: 'Subtitle studio', desc: 'Turn a timed transcript into short SRT or VTT subtitles', file: 'subtitles',
    inputs: [
      area('source', 'SRT, VTT, or lines that start with a time', '0:00 Nobody tells you this about starting a channel.\n0:04 I lost three months because of one mistake.', 12, { open: '.srt,.vtt,.txt' }),
      num('words', 'Words on screen at once', 5), num('shift', 'Move by seconds (can be negative)', 0), select('format', 'Format', [['srt', 'SRT'], ['vtt', 'VTT']]), check('caps', 'ALL CAPS'),
    ],
    fileFor: ({ format }) => `subtitles.${format}`,
    run: ({ source, words, shift, format, caps }) => {
      const cues = parseTranscript(source);
      if (!cues.length) throw new Error('No times were found. Start each line with a time, such as 1:30.');
      const by = number(shift, 'Move by seconds');
      const captions = clipCaptions(cues, 0, cues.at(-1).end, number(words, 'Words', { min: 1, max: 30, integer: true }))
        .map(c => ({ start: Math.max(0, c.start + by), end: c.end + by, text: caps ? c.text.toUpperCase() : c.text })).filter(c => c.end > c.start);
      const srt = toSrt(captions);
      return format === 'srt' ? srt : `WEBVTT\n\n${srt.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2')}`;
    },
  },
  {
    id: 'content-repurposer', name: 'Content repurposer', desc: 'One video or article becomes many posts', sends: 'the text', askLabel: 'Make all selected',
    inputs: [area('source', 'Transcript or article', '', 12, { open: '.txt,.srt,.vtt,.md' }), ...FORMATS.map(([key, label]) => check(key, label, ['x', 'linkedin', 'carousel'].includes(key)))],
    ask: values => {
      const chosen = FORMATS.filter(([key]) => values[key]).map(([, label]) => label);
      if (!chosen.length) throw new Error('Choose at least one format.');
      if (!values.source.trim()) throw new Error('Paste a transcript or article.');
      return ask(`Repurpose this source into each of these: ${chosen.join('; ')}. Put a clear heading in capitals before each one. Give each its own angle and opening, not the same text cut shorter. Use only facts from the source.`, { source: values.source });
    },
  },
  {
    id: 'competitor-tracker', name: 'Competitor tracker', desc: 'Log follower counts and see who grows fastest', save: true,
    inputs: [area('log', 'One line per check: date | account | followers | total posts', '2026-01-01 | @first | 12.4K | 210\n2026-01-31 | @first | 14.1K | 232\n2026-01-01 | @second | 48K | 900\n2026-01-31 | @second | 48.5K | 912', 12)],
    run: ({ log }) => competitorGrowth(log),
  },
  {
    id: 'brand-voice', name: 'Brand voice analyzer', desc: 'Learn a writing style from examples, then write in it', sends: 'the examples and topic', askLabel: 'Describe voice with AI',
    inputs: [area('samples', 'Five or more posts you wrote', '', 12), text('topic', 'Write a new post about (optional)')],
    run: ({ samples }) => (samples.trim() ? voiceStats(samples) : 'Paste your posts to see how you write.'),
    ask: ({ samples, topic }) => ask(`Describe this writer's voice so someone else could copy it: tone, sentence rhythm, word choice, how posts open and close, and things the writer never does. Quote short examples.${topic.trim() ? ' Then write one new post about the topic in that voice.' : ''}`, { samples, topic }),
  },
  { id: 'sponsorship-finder', name: 'Sponsorship finder', desc: 'Find brands to work with and write to them', href: '/creator/deals' },
  { id: 'idea-radar', name: 'Content idea radar', desc: 'See which topics are getting attention now', href: '/creator/research' },
];
