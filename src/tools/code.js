import { area, ask, compact, diffStats, getJson, lines, parseJSON, select, text } from './helpers.js';

const SAMPLE_DIFF = `diff --git a/src/auth.js b/src/auth.js
--- a/src/auth.js
+++ b/src/auth.js
@@ -10,6 +10,9 @@ export async function login(email, password) {
-  const user = await findUser(email);
+  const user = await findUser(email.trim().toLowerCase());
+  if (!user) throw new AuthError('Unknown user');
   return createSession(user);`;

const diffRun = ({ diff }) => {
  const files = diffStats(diff);
  if (!files.length) throw new Error('Paste the output of git diff.');
  return { table: { head: ['File', 'Added', 'Removed'], rows: files.map(f => [f.name, f.added, f.removed]) } };
};

// --- GitHub -----------------------------------------------------------------

const cache = new Map();

async function github(path) {
  if (cache.has(path)) return cache.get(path);
  const response = await fetch(`https://api.github.com/${path}`, { headers: { Accept: 'application/vnd.github+json' } });
  if (response.status === 404) throw new Error('Not found on GitHub. The repository must be public.');
  if (response.status === 403 || response.status === 429) throw new Error('GitHub allows about 60 requests an hour without signing in. Try again later.');
  if (!response.ok) throw new Error(`GitHub answered with status ${response.status}.`);
  const data = await response.json();
  cache.set(path, data);
  return data;
}

export function repoPath(source) {
  const match = source.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/?#].*)?$/);
  if (!match) throw new Error('Enter a GitHub address, such as https://github.com/owner/repo.');
  return `${match[1]}/${match[2]}`;
}

const FOLDERS = {
  src: 'main source code', app: 'application code or routes', pages: 'pages', components: 'user interface parts', lib: 'shared code', utils: 'helpers',
  test: 'tests', tests: 'tests', __tests__: 'tests', docs: 'documentation', examples: 'examples', scripts: 'build or maintenance scripts',
  public: 'static files', assets: 'images and other files', api: 'API code', server: 'server code', packages: 'packages of a monorepo', config: 'settings',
  '.github': 'GitHub workflows and templates', migrations: 'database changes', cmd: 'Go programs', internal: 'private Go code',
};
const KEY_FILES = /(^|\/)(package\.json|requirements\.txt|pyproject\.toml|go\.mod|Cargo\.toml|pom\.xml|build\.gradle(\.kts)?|Gemfile|composer\.json|Dockerfile|docker-compose\.ya?ml|next\.config\.\w+|vite\.config\.\w+|tsconfig\.json|main\.\w+|index\.(js|ts|jsx|tsx)|app\.(js|ts|py)|manage\.py)$/;

async function readRepo(source) {
  const path = repoPath(source);
  const repo = await github(`repos/${path}`);
  const [languages, tree] = await Promise.all([
    github(`repos/${path}/languages`),
    github(`repos/${path}/git/trees/${encodeURIComponent(repo.default_branch)}?recursive=1`),
  ]);
  return { repo, languages, files: tree.tree.filter(item => item.type === 'blob').map(item => item.path), partial: tree.truncated };
}

async function rawFile(repo, name) {
  const response = await fetch(`https://raw.githubusercontent.com/${repo.full_name}/${repo.default_branch}/${name}`);
  return response.ok ? response.text() : '';
}

const languageShare = languages => {
  const total = Object.values(languages).reduce((a, b) => a + b, 0);
  return Object.entries(languages).slice(0, 6).map(([name, bytes]) => `${name} ${Math.round((bytes / total) * 100)}%`).join(', ');
};

// --- Packages ---------------------------------------------------------------

const lowestVersion = range => range.match(/^[\^~>=v\s]*(\d+\.\d+\.\d+(?:-[\w.]+)?)/)?.[1] ?? null;

function usedIn(source, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return new RegExp(`['"]${escaped}(/[^'"]*)?['"]`).test(source);
}

async function checkPackages({ manifest, source }) {
  const { dependencies = {}, devDependencies = {} } = parseJSON(manifest);
  const all = [...Object.entries(dependencies), ...Object.entries(devDependencies).map(([n, v]) => [n, v, true])].slice(0, 80);
  if (!all.length) throw new Error('This package.json has no dependencies.');

  const latest = await Promise.all(all.map(([name]) =>
    getJson(`https://registry.npmjs.org/${name.replace('/', '%2F')}/latest`).then(data => data.version, () => null)));
  const checked = all.map(([name, range]) => ({ name, version: lowestVersion(String(range)) })).filter(p => p.version);
  const response = await fetch('https://api.osv.dev/v1/querybatch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ queries: checked.map(p => ({ version: p.version, package: { name: p.name, ecosystem: 'npm' } })) }),
  });
  if (!response.ok) throw new Error('The vulnerability database did not answer. Try again later.');
  const { results } = await response.json();
  const issues = Object.fromEntries(checked.map((p, i) => [p.name, results[i]?.vulns?.length ?? 0]));

  return {
    rows: [['How to read this', 'Known issues are for the lowest version your range allows. Your lock file may already have a newer one. Packages used only in scripts or config files can look unused.']],
    table: {
      head: ['Package', 'Yours', 'Latest', 'Update', 'Known issues', 'Used in your code'],
      rows: all.map(([name, range, dev], i) => {
        const mine = lowestVersion(String(range));
        const [a, b] = [mine, latest[i]].map(v => v?.split('.').map(Number));
        const update = !a || !b ? 'Unknown' : b[0] > a[0] ? 'Major' : b[0] === a[0] && (b[1] > a[1] || (b[1] === a[1] && b[2] > a[2])) ? 'Minor' : 'Up to date';
        return [
          { text: `${name}${dev ? ' (dev)' : ''}`, url: `https://www.npmjs.com/package/${name}` }, String(range), latest[i] ?? 'Not found', update,
          mine ? issues[name] || 'None' : 'Not checked', source.trim() ? (usedIn(source, name) ? 'Yes' : 'Not found') : 'Not checked',
        ];
      }),
    },
  };
}

// --- SQL --------------------------------------------------------------------

const SQL_RULES = [
  [/\bselect\s+(\w+\.)?\*/i, 'SELECT * reads every column', 'List only the columns you need.'],
  [/\blike\s+'%/i, 'LIKE starts with %', 'A normal index cannot be used. Consider full-text or trigram search.'],
  [/\bwhere\b[\s\S]*\b(lower|upper|date|year|month|cast|substr|substring|coalesce|to_char)\s*\(\s*[\w.]+/i, 'A function wraps a filtered column', 'Compare the plain column, or add an index on the expression.'],
  [/\bnot\s+in\s*\(\s*select/i, 'NOT IN with a subquery', 'Use NOT EXISTS. It is often faster and handles NULL correctly.'],
  [/\bin\s*\(\s*select/i, 'IN with a subquery', 'Compare it with EXISTS or a JOIN.'],
  [/\boffset\s+\d{4,}/i, 'A large OFFSET', 'The database still reads the skipped rows. Page by the last seen key instead.'],
  [/\border\s+by\s+(rand|random|newid)\s*\(/i, 'ORDER BY a random value', 'This sorts the whole table. Pick random keys instead.'],
  [/\bselect\s+distinct\b/i, 'SELECT DISTINCT', 'Check that it is not hiding duplicate rows made by a join.'],
  [/\bwhere\b[\s\S]*\bor\b/i, 'OR in the filter', 'If it is slow, try UNION ALL with one index for each part.'],
  [/\bfrom\s+[\w."`]+(\s+(as\s+)?\w+)?\s*,\s*[\w."`]+/i, 'Tables joined with a comma', 'Use JOIN … ON so a missing condition is easy to see.'],
  [/^\s*(update|delete)\b(?![\s\S]*\bwhere\b)/i, 'UPDATE or DELETE without WHERE', 'This changes every row.'],
];

function sqlFindings(source) {
  if (!source.trim()) throw new Error('Paste a query.');
  const clean = source.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const rows = SQL_RULES.filter(([pattern]) => pattern.test(clean)).map(([, title, advice]) => [title, advice]);
  if (/^\s*(select|with)\b/i.test(clean) && !/\b(where|limit|top|fetch)\b/i.test(clean)) rows.push(['No WHERE or LIMIT', 'The query may read the whole table.']);
  const columns = [...new Set([...clean.matchAll(/(?:\bwhere|\band|\bon|\border\s+by|\bgroup\s+by)\s+([a-z_][\w.]*)(?![\w.]|\s*\()/gi)].map(m => m[1]))];
  if (columns.length) rows.push(['Check for indexes on', columns.join(', ')]);
  rows.push(['Next step', 'Run EXPLAIN ANALYZE (PostgreSQL, MySQL 8) to see where the time really goes.']);
  return { rows };
}

// --- .env -------------------------------------------------------------------

export function parseEnv(source) {
  const entries = {};
  for (const line of lines(source)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][\w.]*)\s*=\s*(.*)$/);
    if (match) entries[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return entries;
}

const list = names => names.join(', ') || 'None';

export default [
  {
    id: 'codebase-explainer', name: 'Codebase explainer', desc: 'See how a public GitHub repository is built',
    action: 'Read repository', contacts: 'GitHub', sends: 'the file list, README and package.json of the repository', askLabel: 'Explain with AI',
    inputs: [text('url', 'GitHub repository', '', 'https://github.com/owner/repo')],
    run: async ({ url }) => {
      const { repo, languages, files, partial } = await readRepo(url);
      const folders = new Map();
      for (const file of files) {
        const top = file.includes('/') ? file.split('/')[0] : '(top level)';
        folders.set(top, (folders.get(top) ?? 0) + 1);
      }
      return {
        rows: [
          ['What it is', repo.description || 'No description'],
          ['Languages', languageShare(languages) || 'Unknown'],
          ['Files', `${files.length}${partial ? ' or more' : ''}`],
          ['Files to read first', files.filter(f => KEY_FILES.test(f)).sort((a, b) => a.split('/').length - b.split('/').length).slice(0, 12).join('\n') || 'None found'],
        ],
        table: { head: ['Folder', 'Files', 'Usually holds'], rows: [...folders].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([name, n]) => [name, n, FOLDERS[name] ?? '']) },
      };
    },
    ask: async ({ url }) => {
      const { repo, files } = await readRepo(url);
      const [readme, manifest] = await Promise.all([rawFile(repo, 'README.md'), rawFile(repo, 'package.json')]);
      const paths = files.filter(f => !/(^|\/)(node_modules|vendor|dist)\/|\.(png|jpe?g|svg|gif|ico|woff2?|lock)$/.test(f)).slice(0, 2500);
      return ask(`Explain the architecture of this repository to a developer who is new to it.
Cover: what it does, the main parts and how they connect, how data or requests flow, where to start reading, and how to run it.
You only see the file list, README and package.json. Say when something is a guess.`, { files: paths.join('\n'), readme: readme.slice(0, 20000), package_json: manifest.slice(0, 8000) });
    },
  },
  {
    id: 'github-insights', name: 'GitHub project insights', desc: 'Activity, releases and most discussed bugs of a repository',
    action: 'Load project', contacts: 'GitHub', inputs: [text('url', 'GitHub repository', '', 'https://github.com/owner/repo')],
    run: async ({ url }) => {
      const path = repoPath(url);
      const [repo, commits, contributors, releases, bugs] = await Promise.all([
        github(`repos/${path}`), github(`repos/${path}/commits?per_page=100`), github(`repos/${path}/contributors?per_page=5`),
        github(`repos/${path}/releases?per_page=1`), github(`search/issues?q=${encodeURIComponent(`repo:${path} is:issue is:open label:bug`)}&sort=comments&per_page=10`),
      ]);
      const monthAgo = Date.now() - 30 * 864e5;
      const recent = commits.filter(c => new Date(c.commit.committer.date) > monthAgo).length;
      return {
        rows: [
          ['Stars and forks', `${compact(repo.stargazers_count)} stars, ${compact(repo.forks_count)} forks`],
          ['Commits in the last 30 days', recent === 100 ? '100 or more' : String(recent)],
          ['Last push', new Date(repo.pushed_at).toLocaleDateString()],
          ['Latest release', releases[0] ? `${releases[0].tag_name}, ${new Date(releases[0].published_at).toLocaleDateString()}` : 'None'],
          ['Open issues and pull requests', String(repo.open_issues_count)],
          ['License', repo.license?.name ?? 'None found'],
          ['Top contributors', contributors.map(c => `${c.login} (${c.contributions})`).join(', ')],
        ],
        table: bugs.items.length ? { head: ['Most discussed open bugs', 'Comments'], rows: bugs.items.map(i => [{ text: i.title, url: i.html_url }, i.comments]) } : undefined,
      };
    },
  },
  {
    id: 'bug-reproducer', name: 'Bug reproducer', desc: 'Turn a bug report into steps and a failing test',
    sends: 'the bug report and code', askLabel: 'Write the test',
    inputs: [
      area('report', 'Bug report', 'Adding the same item twice shows two rows instead of quantity 2.', 6), area('code', 'Related code (optional)', '', 8),
      select('framework', 'Test framework', ['Jest', 'Vitest', 'Playwright', 'Cypress', 'Pytest', 'JUnit 5', 'Go testing', 'RSpec']),
    ],
    ask: ({ report, code, framework }) => ask(`Turn this bug report into a reproducible case.
Give: 1) exact steps, expected and actual result, 2) one minimal ${framework} test that fails while the bug exists, 3) details missing from the report.
Mark any file path, selector or function name you had to assume.`, { report, code }),
  },
  {
    id: 'dependency-cleaner', name: 'Dependency cleaner', desc: 'Find unused, outdated and vulnerable npm packages',
    action: 'Check packages', contacts: 'npm and OSV.dev with your package names and versions',
    inputs: [
      area('manifest', 'package.json', '{\n  "dependencies": {\n    "lodash": "4.17.15",\n    "react": "^18.2.0"\n  }\n}', 10),
      area('source', 'Your code, to find unused packages (optional)', '', 6, { placeholder: 'Paste your files, or the output of: grep -rhE "import|require" src' }),
    ],
    run: checkPackages,
  },
  {
    id: 'regex-ai', name: 'Regex playground AI', desc: 'Describe a pattern, then explain and test it',
    sends: 'the description, pattern and sample text', askLabel: 'Write or explain with AI',
    inputs: [
      text('goal', 'What should it match?', 'Order numbers like AB-1234'), text('pattern', 'Pattern', '[A-Z]{2}-\\d{4}'), text('flags', 'Flags', 'g'),
      area('sample', 'Sample text', 'Orders AB-1234 and XY-9876 shipped. ab-1 did not.', 4),
    ],
    run: ({ pattern, flags, sample }) => {
      let regex;
      try {
        regex = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`);
      } catch (e) {
        throw new Error(e.message, { cause: e });
      }
      const matches = pattern ? [...sample.matchAll(regex)].slice(0, 200) : [];
      if (!matches.length) return { rows: [['Matches', 'None']] };
      return { table: { head: ['Match', 'Position', 'Groups'], rows: matches.map(m => [m[0], m.index, m.slice(1).join(', ')]) } };
    },
    ask: ({ goal, pattern, sample }) => ask(`Write a JavaScript regular expression for the goal. If the current pattern already does it, keep it.
Give the pattern on the first line, then explain each part in a short list, then one thing it should match and one it should not.
Point out any risk of very slow matching.`, { goal, current_pattern: pattern, sample }),
  },
  {
    id: 'sql-optimizer', name: 'SQL query optimizer', desc: 'Spot slow patterns in a query and fix them',
    sends: 'the query and table details', askLabel: 'Optimize with AI',
    inputs: [
      area('query', 'Query', "SELECT * FROM orders o\nJOIN users u ON u.id = o.user_id\nWHERE LOWER(u.email) LIKE '%@example.com'\nORDER BY o.created_at DESC", 9),
      area('schema', 'Tables, indexes or EXPLAIN output (optional)', '', 5), select('db', 'Database', ['PostgreSQL', 'MySQL', 'SQLite', 'SQL Server']),
    ],
    run: ({ query }) => sqlFindings(query),
    ask: ({ query, schema, db }) => ask(`Improve this ${db} query. Give the rewritten query, the indexes to add as SQL, and why each change helps.
The result must stay the same. Say what you need to know if the table details are missing.`, { query, details: schema }),
  },
  {
    id: 'commit-assistant', name: 'Git commit assistant', desc: 'Get a commit message from your code changes',
    sends: 'the diff', askLabel: 'Write commit message', inputs: [area('diff', 'Output of git diff --staged', SAMPLE_DIFF, 14)],
    run: diffRun,
    ask: ({ diff }) => ask(`Write one Conventional Commits message for this diff: a subject under 72 characters, and a short body only if the reason is not obvious.
Return only the message.`, { diff }),
  },
  {
    id: 'pr-generator', name: 'PR description generator', desc: 'Get a pull request description from a diff',
    sends: 'the diff and notes', askLabel: 'Write description', inputs: [area('diff', 'Output of git diff main', SAMPLE_DIFF, 12), area('notes', 'Why you made the change (optional)', '', 3)],
    run: diffRun,
    ask: ({ diff, notes }) => ask(`Write a pull request description in Markdown with a title, "Why", "Changes", "How to test" and "Risks".
Only describe what the diff shows. Leave a [TODO] where you cannot know something, such as tests that were run.`, { diff, notes }),
  },
  {
    id: 'database-visualizer', name: 'Database visualizer', desc: 'Turn CREATE TABLE statements into a diagram you can move around', screen: true,
  },
  {
    id: 'env-manager', name: 'Environment variable manager', desc: 'Compare .env files and make a safe example file',
    inputs: [
      area('dev', 'Development .env', 'DATABASE_URL=postgres://localhost/app\nJWT_SECRET=dev-secret\nDEBUG=true', 7),
      area('prod', 'Production .env', 'DATABASE_URL=postgres://db.internal/app\nJWT_SECRET=dev-secret', 7),
    ],
    run: ({ dev, prod }) => {
      const [a, b] = [parseEnv(dev), parseEnv(prod)];
      const names = [...new Set([...Object.keys(a), ...Object.keys(b)])];
      if (!names.length) throw new Error('Paste lines such as NAME=value.');
      return {
        rows: [
          ['Missing in production', list(names.filter(n => !(n in b)))],
          ['Missing in development', list(names.filter(n => !(n in a)))],
          ['Secrets shared by both (use different ones)', list(names.filter(n => a[n] && a[n] === b[n] && /secret|key|token|password|pwd|private/i.test(n)))],
          ['Empty', list(names.filter(n => a[n] === '' || b[n] === ''))],
          ['.env.example, safe to commit', names.map(n => `${n}=`).join('\n')],
        ],
      };
    },
  },
  {
    id: 'code-migration', name: 'Code migration assistant', desc: 'Move code to a newer framework or library version',
    sends: 'the code', askLabel: 'Migrate code',
    inputs: [text('from', 'From', 'React class components'), text('to', 'To', 'React function components with hooks'), area('code', 'Code', '', 14)],
    ask: ({ from, to, code }) => ask(`Migrate this code from ${from} to ${to}. Keep the behaviour the same.
Return the full new code, then a short list of what changed, what to check by hand, and commands or official codemods that help with a whole project.`, { code }),
  },
];
