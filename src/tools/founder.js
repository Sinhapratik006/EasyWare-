import { area, ask, compact, getJson, lines, money, number, round, select, splitRows, text } from './helpers.js';

const HN = 'https://hn.algolia.com/api/v1/';
const discussion = id => `https://news.ycombinator.com/item?id=${id}`;

function hackerNews(query, options = {}, path = 'search') {
  return getJson(`${HN}${path}?${new URLSearchParams({ typoTolerance: 'false', query, hitsPerPage: '30', ...options })}`).then(data => data.hits);
}

const plainText = html => new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// --- Landing pages ----------------------------------------------------------

function checkPage(html) {
  if (!html.trim()) throw new Error('Paste the HTML of the page. In your browser, choose “View page source” and copy all.');
  const page = new DOMParser().parseFromString(html, 'text/html');
  const title = page.title.trim();
  const description = page.querySelector('meta[name="description" i]')?.content?.trim() ?? '';
  const h1 = [...page.querySelectorAll('h1')].map(h => h.textContent.trim()).filter(Boolean);
  const buttons = [...page.querySelectorAll('button, a[class*="btn" i], a[class*="button" i], a[class*="cta" i], input[type="submit" i]')].map(b => (b.value || b.textContent || '').trim()).filter(Boolean);
  const vague = buttons.filter(b => /^(submit|click here|learn more|read more|continue|go|send)$/i.test(b));
  const images = [...page.images];
  page.querySelectorAll('script, style, noscript').forEach(node => node.remove());
  const copy = page.body.textContent.replace(/\s+/g, ' ').trim();
  const has = (pattern, yes, no) => (pattern.test(copy) ? yes : no);
  return {
    copy, title, h1, buttons,
    rows: [
      ['Page title', !title ? 'Missing. Add one that says what the product does.' : title.length > 60 ? `${title.length} characters. Search results cut it off after about 60.` : `Good: ${title}`],
      ['Description for search', !description ? 'Missing' : description.length > 160 ? `${description.length} characters. About 160 are shown.` : 'Good'],
      ['Main headline', !h1.length ? 'No H1 found. If the page is built by JavaScript, copy the HTML from the Elements tab instead.' : h1.length > 1 ? `${h1.length} H1 headings. Keep one: ${h1[0]}` : `One: ${h1[0]}`],
      ['Buttons', buttons.length ? [...new Set(buttons)].slice(0, 8).join(', ') : 'None found. Give visitors one clear next step.'],
      ['Vague buttons', vague.length ? `${[...new Set(vague)].join(', ')}. Say what happens next, such as “Start free trial”.` : 'None'],
      ['Proof from customers', has(/testimonial|trusted by|customers|reviews?|case stud|rated/i, 'Found', 'Not found. Add a real quote, logo or number.')],
      ['Price', has(/pricing|[$€£₹]\s?\d|free|per month|\/mo/i, 'Mentioned', 'Not mentioned')],
      ['Lowers the risk', has(/money.back|refund|cancel any ?time|no credit card|guarantee|free trial/i, 'Found', 'Not found. Consider a trial, a refund or “cancel anytime”.')],
      ['Form fields', String(page.querySelectorAll('input:not([type="hidden" i]):not([type="submit" i]), select, textarea').length)],
      ['Images without a description', `${images.filter(i => !i.hasAttribute('alt')).length} of ${images.length}`],
      ['Works on phones', page.querySelector('meta[name="viewport" i]') ? 'Viewport tag found' : 'No viewport tag. The page will look tiny on phones.'],
      ['Words', String(copy.split(' ').filter(Boolean).length)],
    ],
  };
}

// --- Prices, revenue and funnels --------------------------------------------

const priceOf = value => Number(value.replace(/,/g, '').match(/\d+(\.\d+)?/)?.[0] ?? NaN);

function priceChanges(source) {
  const plans = new Map();
  for (const [date, company, plan, price] of splitRows(source, 4)) {
    if (Number.isNaN(Date.parse(date)) || Number.isNaN(priceOf(price))) throw new Error(`Check this line: ${date} | ${company} | ${plan} | ${price}`);
    const key = `${company} – ${plan}`;
    plans.set(key, [...(plans.get(key) ?? []), { date, price, value: priceOf(price) }]);
  }
  return {
    table: {
      head: ['Plan', 'Price now', 'Last change', 'Since first check', 'Last checked'],
      rows: [...plans].map(([name, log]) => {
        const sorted = log.toSorted((a, b) => Date.parse(a.date) - Date.parse(b.date));
        const [first, last] = [sorted[0], sorted.at(-1)];
        const change = sorted.findLastIndex((entry, i) => i > 0 && entry.value !== sorted[i - 1].value);
        const percent = first.value ? ((last.value - first.value) / first.value) * 100 : 0;
        return [name, last.price, change > 0 ? `${sorted[change - 1].price} to ${sorted[change].price}, ${sorted[change].date}` : 'None', `${percent > 0 ? '+' : ''}${round(percent, 1)}%`, last.date];
      }),
    },
  };
}

const monthNumber = value => {
  const match = value.match(/^(\d{4})-(\d{1,2})/);
  if (!match || match[2] < 1 || match[2] > 12) throw new Error(`“${value}” is not a month such as 2026-01.`);
  return match[1] * 12 + Number(match[2]) - 1;
};
const monthName = n => `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;

// A customer counts from the start month up to, but not including, the month they left.
export function revenue(source, now = new Date()) {
  const customers = splitRows(source, 3).map(([name, price, start, end]) => {
    const value = priceOf(price);
    if (Number.isNaN(value)) throw new Error(`No price for ${name}.`);
    return { name, value, start: monthNumber(start), end: end ? monthNumber(end) : Infinity };
  });
  const current = now.getFullYear() * 12 + now.getMonth();
  const first = Math.max(Math.min(...customers.map(c => c.start)), current - 35);
  const active = month => customers.filter(c => c.start <= month && c.end > month);
  const mrr = month => active(month).reduce((sum, c) => sum + c.value, 0);
  const rows = [];
  for (let month = first; month <= current; month++) {
    const before = active(month - 1);
    const left = before.filter(c => c.end === month);
    rows.push([monthName(month), money(mrr(month)), active(month).length, customers.filter(c => c.start === month).length, left.length, before.length ? `${round((left.length / before.length) * 100, 1)}%` : '']);
  }
  const people = active(current).length;
  const growth = mrr(current - 1) ? ((mrr(current) - mrr(current - 1)) / mrr(current - 1)) * 100 : null;
  return {
    rows: [
      ['MRR, monthly recurring revenue', money(mrr(current))], ['ARR, yearly recurring revenue', money(mrr(current) * 12)], ['Paying customers', String(people)],
      ['Average per customer', people ? money(mrr(current) / people) : '0'], ['MRR change from last month', growth === null ? 'No revenue last month' : `${growth > 0 ? '+' : ''}${round(growth, 1)}%`],
    ],
    table: { head: ['Month', 'MRR', 'Customers', 'New', 'Left', 'Churn'], rows: rows.reverse() },
  };
}

function funnel(source) {
  const steps = splitRows(source, 2).map(([name, users]) => ({ name, users: number(users.replace(/,/g, ''), `Users at “${name}”`, { min: 0 }) }));
  if (steps.length < 2) throw new Error('Enter at least two steps.');
  const lost = steps.slice(1).map((step, i) => ({ from: steps[i].name, to: step.name, count: steps[i].users - step.users, share: steps[i].users ? ((steps[i].users - step.users) / steps[i].users) * 100 : 0 }));
  const worst = lost.reduce((a, b) => (b.share > a.share ? b : a));
  return {
    rows: [
      ['Finish the whole flow', `${round(steps[0].users ? (steps.at(-1).users / steps[0].users) * 100 : 0, 1)}%`], ['Biggest drop', `${worst.from} to ${worst.to}: ${round(worst.share, 1)}% leave (${worst.count} people)`],
      ['What to do', 'Watch five people do this step. Then remove a field, explain why you ask, or move the step to later.'],
    ],
    table: { head: ['Step', 'Users', 'Left before this step', 'Of all who started'], rows: steps.map((s, i) => [s.name, s.users, i ? `${round(lost[i - 1].share, 1)}%` : '', `${round(steps[0].users ? (s.users / steps[0].users) * 100 : 0, 1)}%`]) },
  };
}

// --- Feedback and changelogs ------------------------------------------------

const THEMES = {
  'Bugs and crashes': /crash|bug|error|broken|doesn'?t work|not working|fail|freez|glitch/i, Speed: /slow|lag|loading|wait|performance|speed/i, Price: /price|pricing|expensive|cost|cheap|subscription|refund/i,
  'Ease of use': /confus|hard to|difficult|complicated|can'?t find|unclear|intuitive/i, 'Missing features': /wish|would be (nice|great)|please add|missing|need(s)? (a|an|to)|support for|integrat/i,
  Support: /support|customer service|reply|response|help desk/i, 'Login and account': /log ?in|password|account|sign ?(up|in)/i, Design: /design|ugly|beautiful|interface|\bui\b|dark mode/i,
};
const BAD = /\b(bad|hate|terrible|awful|worst|slow|broken|crash\w*|annoying|confusing|expensive|bug\w*|fail\w*|error\w*|can'?t|doesn'?t|not working|disappoint\w*|useless)\b/i;

function feedbackThemes(source) {
  const items = lines(source).map(l => l.replace(/^[-*•\d.)\s]+/, '').trim()).filter(Boolean);
  if (!items.length) throw new Error('Paste one review or message per line.');
  const groups = Object.entries(THEMES).map(([name, pattern]) => [name, items.filter(i => pattern.test(i))]).filter(([, list]) => list.length).sort((a, b) => b[1].length - a[1].length);
  const other = items.filter(i => !Object.values(THEMES).some(p => p.test(i)));
  if (other.length) groups.push(['Other', other]);
  return {
    rows: [['Messages', String(items.length)], ['Sound negative', String(items.filter(i => BAD.test(i)).length)]],
    table: { head: ['Theme', 'Messages', 'Example'], rows: groups.map(([name, list]) => [name, list.length, (list.find(i => BAD.test(i)) ?? list[0]).slice(0, 200)]) },
  };
}

const COMMIT_GROUPS = [['Breaking changes', null], ['New', ['feat', 'feature']], ['Fixed', ['fix', 'bugfix', 'hotfix']], ['Faster', ['perf']], ['Changed', ['refactor', 'style', 'revert']], ['Documentation', ['docs', 'doc']]];
const INTERNAL = ['chore', 'ci', 'build', 'test', 'tests'];

export function changelog({ log, version }) {
  const groups = new Map([...COMMIT_GROUPS.map(([name]) => [name, []]), ['Other', []]]);
  for (const line of lines(log)) {
    const message = line.trim().replace(/^[*|/\\ ]*\b[0-9a-f]{7,40}\b\s+(\([^)]*\)\s+)?/, '');
    if (!message || /^Merge (branch|pull request|remote)/.test(message)) continue;
    const [, type, scope, breaking, subject] = message.match(/^(\w+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/) ?? [null, null, null, null, message];
    if (!breaking && INTERNAL.includes(type?.toLowerCase())) continue;
    const group = breaking ? 'Breaking changes' : COMMIT_GROUPS.find(([, types]) => types?.includes(type?.toLowerCase()))?.[0] ?? 'Other';
    groups.get(group).push(`- ${scope ? `${scope}: ` : ''}${subject[0].toUpperCase()}${subject.slice(1)}`);
  }
  const body = [...groups].filter(([, list]) => list.length).map(([name, list]) => `### ${name}\n\n${[...new Set(list)].join('\n')}`);
  if (!body.length) throw new Error('No changes for users were found. Merges, tests and chores are left out.');
  return `## ${version.trim() || 'Unreleased'}\n\n${body.join('\n\n')}`;
}

// --- Waitlist ---------------------------------------------------------------

function waitlistPage({ name, headline, details, button, color, endpoint }) {
  if (!/^https:\/\/\S+$/.test(endpoint.trim())) throw new Error('Enter the https:// address that receives sign-ups. Form services such as Formspree or Basin give you one.');
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Use a color such as #d62718.');
  const points = lines(details).map(l => l.trim()).filter(Boolean).map(l => `    <li>${escapeHtml(l)}</li>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(name)} - join the waitlist</title>
<meta name="description" content="${escapeHtml(headline)}">
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font: 18px/1.5 system-ui, sans-serif; color: #141414; background: #fff }
  main { max-width: 34rem; padding: 2rem }
  h1 { font-size: clamp(2rem, 7vw, 3.2rem); line-height: 1.1; margin: .5rem 0 1rem }
  form { display: flex; flex-wrap: wrap; gap: .6rem; margin-top: 2rem }
  label { width: 100%; font-weight: 600 }
  input, button { font: inherit; padding: .7rem 1rem; border: 2px solid #141414; border-radius: 6px }
  input { flex: 1 1 14rem; min-width: 0 }
  button { background: ${color}; color: #fff; font-weight: 700; cursor: pointer }
</style>
</head>
<body>
<main>
  <strong>${escapeHtml(name)}</strong>
  <h1>${escapeHtml(headline)}</h1>
  <ul>
${points}
  </ul>
  <form action="${escapeHtml(endpoint.trim())}" method="post">
    <label for="email">Email</label>
    <input id="email" name="email" type="email" autocomplete="email" required>
    <button>${escapeHtml(button)}</button>
  </form>
</main>
</body>
</html>`;
}

export default [
  {
    id: 'idea-validator', name: 'SaaS idea validator', desc: 'Find real discussions about a problem, then score the idea', action: 'Find discussions', contacts: 'the Hacker News search service', save: true,
    sends: 'the idea and the titles of the discussions found', askLabel: 'Score idea with AI',
    inputs: [text('idea', 'Idea', 'An app that reminds freelancers to chase unpaid invoices'), text('customer', 'Who has the problem?', 'Freelance designers'), text('query', 'Search words for the problem', 'freelance unpaid invoices')],
    run: async ({ query }) => {
      if (!query.trim()) throw new Error('Enter search words.');
      const hits = await hackerNews(query, { tags: 'story' });
      if (!hits.length) return { rows: [['Result', 'No discussions on Hacker News. Try shorter words. This alone does not mean the idea is bad.']] };
      return {
        rows: [['Discussions found', hits.length === 30 ? '30 or more' : String(hits.length)], ['Next step', 'Read the comments for complaints and tools people already pay for. Then talk to five possible customers.']],
        table: { head: ['Hacker News discussion', 'Points', 'Comments', 'Year'], rows: hits.sort((a, b) => b.num_comments - a.num_comments).slice(0, 15).map(h => [{ text: h.title, url: discussion(h.objectID) }, h.points, h.num_comments ?? 0, h.created_at.slice(0, 4)]) },
      };
    },
    ask: async ({ idea, customer, query }) => {
      const hits = query.trim() ? await hackerNews(query, { tags: 'story' }) : [];
      return ask(`Evaluate this software business idea critically. Cover: how painful and frequent the problem is, who pays, likely competitors and what people use today, the riskiest assumption, and the cheapest test to run this week. Score pain, reach, willingness to pay and competition from 1 to 10 with one reason each.
Separate what the evidence shows from your own guesses, and say that competitors must be checked.`, { idea, customer, discussion_titles: hits.map(h => `${h.title} (${h.num_comments ?? 0} comments)`).join('\n') });
    },
  },
  {
    id: 'landing-analyzer', name: 'Landing page analyzer', desc: 'Check a page for things that stop people signing up', sends: 'the text of the page', askLabel: 'Review copy with AI',
    inputs: [area('html', 'HTML of the page', '<title>Acme</title>\n<h1>Welcome</h1>\n<p>The best tool for teams.</p>\n<button>Submit</button>', 16, { open: '.html,.htm' })],
    run: ({ html }) => ({ rows: checkPage(html).rows }),
    ask: ({ html }) => {
      const { copy, title, h1, buttons } = checkPage(html);
      return ask('Review this landing page for conversion. Say in one sentence what a first-time visitor would think it does. Then give the five changes with the biggest effect, each with a rewritten example, most important first. Do not invent customers, numbers or quotes.', { title, headline: h1.join(' / '), buttons: buttons.join(', '), text: copy.slice(0, 20000) });
    },
  },
  {
    id: 'price-tracker', name: 'Competitor pricing tracker', desc: 'Log prices and see every change', save: true,
    inputs: [area('log', 'One line per check: date | company | plan | price', '2026-01-10 | Acme | Pro | $29\n2026-03-02 | Acme | Pro | $35\n2026-01-10 | Globex | Team | $49\n2026-03-02 | Globex | Team | $49', 12)], run: ({ log }) => priceChanges(log),
  },
  {
    id: 'changelog-generator', name: 'Changelog generator', desc: 'Turn Git commits into release notes', file: 'CHANGELOG.md', sends: 'the commit messages', askLabel: 'Write for users with AI',
    inputs: [area('log', 'Output of git log --oneline', 'a1b2c3d feat(auth): add password reset\nb2c3d4e fix: stop double charge on retry\nc3d4e5f chore: update packages\nd4e5f6a feat!: remove the v1 API', 12), text('version', 'Version', '1.4.0')],
    run: changelog,
    ask: ({ log, version }) => ask(`Write release notes for version ${version || '(next)'} for people who use the product, not developers. Group by New, Improved and Fixed. Leave out internal work. Say what each change means for the user, using only what the commits say.`, { commits: log }),
  },
  {
    id: 'feedback-analyzer', name: 'Customer feedback analyzer', desc: 'Group reviews into problems you can act on', sends: 'the feedback (remove names and emails first)', askLabel: 'Find problems with AI',
    inputs: [area('feedback', 'One review or message per line', 'The app crashes when I upload a photo\nToo expensive for a small team\nLove it, but loading is slow\nPlease add dark mode', 14, { open: '.txt,.csv' })], run: ({ feedback }) => feedbackThemes(feedback),
    ask: ({ feedback }) => ask('Group this customer feedback into distinct problems. For each give: how many messages mention it, one exact quote, how serious it is, and one action to take. Sort by importance. Finish with what people like.', { feedback }),
  },
  {
    id: 'revenue-dashboard', name: 'SaaS revenue dashboard', desc: 'MRR, ARR, churn and customers by month', save: true,
    inputs: [area('customers', 'One line per customer: name | monthly price | start month | month they left (optional)', 'Acme | 49 | 2026-01\nGlobex | 99 | 2026-02\nInitech | 49 | 2026-02 | 2026-06\nUmbrella | 199 | 2026-09', 12, { open: '.txt,.csv' })], run: ({ customers }) => revenue(customers),
  },
  {
    id: 'waitlist-builder', name: 'Waitlist builder', desc: 'Make a sign-up page to collect early access emails', file: 'waitlist.html',
    inputs: [
      text('name', 'Product name', 'Acme'), text('headline', 'Headline', 'Get paid without chasing anyone'), area('details', 'Reasons to join, one per line', 'Automatic reminders\nWorks with your invoices', 4), text('button', 'Button', 'Join the waitlist'),
      { ...text('color', 'Button color', '#d62718'), type: 'color' }, text('endpoint', 'Where sign-ups are sent', 'https://formspree.io/f/your-id'),
    ],
    run: waitlistPage,
  },
  { id: 'voting-board', name: 'Feature voting board', desc: 'Collect feature ideas and rank them by votes', screen: true },
  {
    id: 'startup-directory', name: 'Startup directory', desc: 'Discover new startups and products launched on Hacker News', action: 'Show launches', contacts: 'the Hacker News search service',
    inputs: [text('query', 'Topic (optional)', '', 'e.g. design'), select('type', 'Show', [['show', 'New products (Show HN)'], ['launch', 'Funded startups (Launch HN)']]), select('days', 'From', [['7', 'Last week'], ['30', 'Last month'], ['365', 'Last year']], '30')],
    run: async ({ query, type, days }) => {
      const since = Math.floor(Date.now() / 1000) - days * 86400;
      const hits = type === 'show'
        ? await hackerNews(query, { tags: 'show_hn', numericFilters: `created_at_i>${since},points>3`, hitsPerPage: '50' })
        : (await hackerNews(`"Launch HN" ${query}`, { tags: 'story', numericFilters: `created_at_i>${since}`, hitsPerPage: '50' })).filter(h => /^Launch HN/i.test(h.title));
      if (!hits.length) throw new Error('No launches found. Try a longer period or another topic.');
      return {
        table: {
          head: ['Launch', 'Website', 'Founder', 'Points', 'Date'],
          rows: hits.sort((a, b) => b.points - a.points).slice(0, 30).map(h => [{ text: h.title.replace(/^(Show|Launch) HN:?\s*/i, ''), url: discussion(h.objectID) }, h.url ? { text: new URL(h.url).hostname.replace(/^www\./, ''), url: h.url } : '', h.author, compact(h.points), h.created_at.slice(0, 10)]),
        },
      };
    },
  },
  {
    id: 'onboarding-analyzer', name: 'User onboarding analyzer', desc: 'Find the step where people give up', save: true,
    inputs: [area('steps', 'One line per step: step | users', 'Opened sign-up page | 1200\nCreated account | 640\nVerified email | 590\nFirst project | 210\nInvited a teammate | 95', 10)], run: ({ steps }) => funnel(steps),
  },
  {
    id: 'lead-finder', name: 'Founder lead finder', desc: 'Find people who publicly ask for what you sell', action: 'Find people', contacts: 'the Hacker News search service',
    inputs: [text('topic', 'What do you offer?', 'crm'), select('signal', 'People who are', [['looking for', 'Looking for a tool'], ['alternative to', 'Wanting an alternative'], ['frustrated with', 'Frustrated'], ['cofounder', 'Looking for a cofounder'], ['investor', 'Talking about investors']]), select('days', 'From', [['30', 'Last month'], ['365', 'Last year']], '365')],
    run: async ({ topic, signal, days }) => {
      const since = Math.floor(Date.now() / 1000) - days * 86400;
      const hits = await hackerNews(`"${signal}" ${topic}`, { tags: 'comment', numericFilters: `created_at_i>${since}`, advancedSyntax: 'true', hitsPerPage: '200' }, 'search_by_date');
      // Keep comments that name the topic right after the signal, as in "looking for an invoicing tool".
      // A cofounder or investor can be named before the topic or after it.
      const before = /\s/.test(signal) ? 0 : 150;
      const words = topic.toLowerCase().split(/\s+/).filter(Boolean);
      const comments = hits.map(h => {
        const comment = plainText(h.comment_text ?? '');
        const at = comment.toLowerCase().indexOf(signal);
        const near = comment.slice(Math.max(0, at - before), at + 130).toLowerCase();
        return { h, comment, at: Math.max(0, at - 80), fits: at >= 0 && !/willing to relocate/i.test(comment) && words.some(word => near.includes(word)) };
      }).filter(c => c.fits).slice(0, 30);
      if (!comments.length) throw new Error('Nobody found. Try one broader word.');
      return {
        rows: [['Before you write', 'These are public Hacker News comments. Reply helpfully in the discussion, and do not send bulk messages.']],
        table: {
          head: ['Person', 'What they wrote', 'Date'],
          rows: comments.map(({ h, comment, at }) => [
            { text: h.author, url: discussion(h.objectID) }, `${at ? '…' : ''}${comment.slice(at, at + 260)}${comment.length > at + 260 ? '…' : ''}`, h.created_at.slice(0, 10),
          ]),
        },
      };
    },
  },
];
