const HOOKS = [
  ['Question', /\?|^(why|what|how|who|when|is|are|do|does|did|can|could|would|should|have you)\b/i],
  ['How-to', /\bhow (to|i|we|you)\b/i],
  ['Number or list', /^\W*(top )?\d+\b|\b\d+ (ways|things|tips|steps|reasons|mistakes|lessons|tools|rules|ideas|hacks)\b/i],
  ['Warning', /\b(stop|don'?t|never|avoid|mistakes?|warning|beware|wrong)\b/i],
  ['Curiosity', /\b(secrets?|nobody|no one|hidden|truth|what happened|turns out|you won'?t believe|finally)\b/i],
  ['Personal story', /^\W*(i|we|my)\b|\b(i (quit|tried|built|made|lost|spent|learned|failed))\b/i],
  ['Proof or result', /[$₹€£]\s?\d|\b\d+(\.\d+)?\s?(%|k|m|x|million|billion|lakh|crore)\b|\bin \d+ (days?|weeks?|months?|hours?|minutes?)\b/i],
  ['Comparison', /\bvs\.?\b|\bversus\b|\binstead of\b|\bbetter than\b/i],
];

export const hookTypes = text => HOOKS.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);

// "12.4K" to 12400. NaN when it is not a count.
export function parseCount(text) {
  const match = String(text).trim().replace(/,/g, '').match(/^(\d+(?:\.\d+)?)\s*([kmb])?(?:\s*(?:views|likes))?$/i);
  return match ? Number(match[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[match[2]?.toLowerCase()] ?? 1) : NaN;
}

// One post per line: "title | views" or "title | views | account". Tabs work too.
export function parsePosts(text) {
  const posts = [];
  const skipped = [];
  for (const line of text.split(/\r?\n/).filter(l => l.trim())) {
    const parts = line.split(/\t|\|/).map(part => part.trim());
    const at = parts.findIndex((part, i) => i > 0 && !Number.isNaN(parseCount(part)));
    if (at < 1 || !parts[0]) skipped.push(line);
    else posts.push({ title: parts.slice(0, at).join(' | '), views: parseCount(parts[at]), account: parts[at + 1] || '' });
  }
  return { posts, skipped };
}

const average = values => values.reduce((a, b) => a + b, 0) / values.length;

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function groupAverages(posts, namesOf) {
  const groups = new Map();
  for (const post of posts) {
    for (const name of namesOf(post)) groups.set(name, [...(groups.get(name) ?? []), post.views]);
  }
  return [...groups]
    .map(([name, views]) => ({ name, count: views.length, average: average(views) }))
    .sort((a, b) => b.average - a.average);
}

export function analysePosts(posts) {
  const typical = median(posts.map(post => post.views));
  const namesOf = post => {
    const types = hookTypes(post.title);
    return types.length ? types : ['Plain statement'];
  };
  return {
    typical,
    hooks: groupAverages(posts, namesOf),
    accounts: groupAverages(posts.filter(post => post.account), post => [post.account]),
    winners: posts
      .filter(post => typical > 0 && post.views >= typical * 1.5)
      .sort((a, b) => b.views - a.views)
      .map(post => ({ ...post, times: post.views / typical, hooks: namesOf(post) })),
  };
}

const IDEAS = {
  Question: ['Should you still bother with {topic}?', 'What does nobody ask about {topic}?'],
  'How-to': ['How to start with {topic} when you have no time', 'How I would learn {topic} from zero today'],
  'Number or list': ['5 things I wish I knew before {topic}', '3 {topic} habits you can copy this week'],
  Warning: ['Stop doing this with {topic}', 'The {topic} mistake almost every beginner makes'],
  Curiosity: ['The part of {topic} nobody talks about', 'The truth about {topic} after one year'],
  'Personal story': ['I tried {topic} for 30 days. Here is what changed', 'My worst day with {topic}, and what it taught me'],
  'Proof or result': ['My {topic} results after 30 days, with real numbers', 'One small {topic} change, measured for a week'],
  Comparison: ['{topic}: cheap vs expensive', '{topic}: beginner vs expert'],
  'Plain statement': ['A simple guide to {topic}', 'What a normal day of {topic} looks like'],
};

// Ideas without AI: fill-in titles, starting with the hook types that worked best.
export function templateIdeas(topic, bestHooks = []) {
  const order = [...new Set([...bestHooks, ...Object.keys(IDEAS)])];
  return order.flatMap(hook => (IDEAS[hook] ?? []).map(idea => {
    const title = idea.replace('{topic}', topic);
    return { title: title[0].toUpperCase() + title.slice(1), hook };
  })).slice(0, 8);
}
