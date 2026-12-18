import { area, ask, bytesToBase64, check, lines, number, num, parseJSON, round, select, splitWords, text, toBytes, toUrlSafe } from './helpers.js';

// --- JSON -------------------------------------------------------------------

const isObject = value => value !== null && typeof value === 'object';

// { a: [{ b: 1 }] } to { 'a[0].b': 1 }
export function flatten(value, path = '', out = {}) {
  const entries = isObject(value) ? Object.entries(value) : [];
  if (!entries.length) out[path || '(root)'] = value;
  for (const [key, child] of entries) flatten(child, Array.isArray(value) ? `${path}[${key}]` : path ? `${path}.${key}` : key, out);
  return out;
}

const mapObject = (value, change) => {
  if (Array.isArray(value)) return value.map(item => mapObject(item, change));
  if (!isObject(value)) return value;
  return Object.fromEntries(change(Object.entries(value)).map(([key, child]) => [key, mapObject(child, change)]));
};

const camel = key => splitWords(key).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join('') || key;
const snake = key => splitWords(key).join('_').toLowerCase() || key;
const isEmpty = value => value === null || value === '' || (isObject(value) && !Object.keys(value).length);

const TRANSFORMS = {
  format: value => value,
  sort: value => mapObject(value, entries => entries.sort(([a], [b]) => a.localeCompare(b))),
  camel: value => mapObject(value, entries => entries.map(([k, v]) => [camel(k), v])),
  snake: value => mapObject(value, entries => entries.map(([k, v]) => [snake(k), v])),
  clean: value => mapObject(value, entries => entries.filter(([, v]) => !isEmpty(v))),
  flat: value => flatten(value),
};

function pick(value, path) {
  for (const key of path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean)) {
    if (!isObject(value) || !Object.hasOwn(value, key)) throw new Error(`Nothing found at “${key}”.`);
    value = value[key];
  }
  return value;
}

const typeName = value => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

// --- OpenAPI ----------------------------------------------------------------

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'];
const schemaName = schema => schema?.$ref?.split('/').pop() ?? (schema?.type === 'array' ? `${schemaName(schema.items)}[]` : schema?.type ?? 'any');

async function openApiToMarkdown(source) {
  const { parse } = await import('yaml');
  let doc;
  try {
    doc = parse(source);
  } catch (e) {
    throw new Error(`This is not valid JSON or YAML: ${e.message}`, { cause: e });
  }
  if (!isObject(doc?.paths)) throw new Error('Paste an OpenAPI or Swagger file with a "paths" section, or use AI to document route code.');
  const out = [`# ${doc.info?.title ?? 'API'}${doc.info?.version ? ` ${doc.info.version}` : ''}`, doc.info?.description, doc.servers?.[0]?.url && `Base URL: ${doc.servers[0].url}`];
  for (const [path, operations] of Object.entries(doc.paths)) {
    for (const method of METHODS.filter(m => operations?.[m])) {
      const op = operations[method];
      out.push(`## ${method.toUpperCase()} ${path}`, op.summary ?? op.description);
      const params = [...(operations.parameters ?? []), ...(op.parameters ?? [])].filter(p => p.name);
      if (params.length) {
        out.push(['| Parameter | In | Type | Required |', '| --- | --- | --- | --- |', ...params.map(p => `| ${p.name} | ${p.in} | ${schemaName(p.schema ?? p)} | ${p.required ? 'Yes' : 'No'} |`)].join('\n'));
      }
      const bodySchema = Object.values(op.requestBody?.content ?? {})[0]?.schema;
      if (bodySchema) out.push(`Request body: ${schemaName(bodySchema)}`);
      const answers = Object.entries(op.responses ?? {}).map(([status, r]) => `- ${status}: ${r?.description ?? ''}`);
      if (answers.length) out.push(`Responses:\n\n${answers.join('\n')}`);
    }
  }
  return out.filter(Boolean).join('\n\n');
}

// --- Security ---------------------------------------------------------------

const SECRETS = [
  ['AWS access key', /\b(AKIA|ASIA)[A-Z0-9]{16}\b/], ['GitHub token', /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,})\b/],
  ['Anthropic key', /\bsk-ant-[\w-]{20,}/], ['OpenAI key', /\bsk-(proj-)?(?!ant-)[A-Za-z0-9_-]{20,}/], ['Stripe live key', /\b[rs]k_live_[A-Za-z0-9]{16,}/],
  ['Google API key', /\bAIza[\w-]{35}/], ['Slack token', /\bxox[abprs]-[\w-]{10,}/], ['Private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['Token (JWT)', /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+/], ['Password in a URL', /\b\w+:\/\/[^\s:/@]+:[^\s@/]+@/],
  ['Password or secret in code', /(password|passwd|secret|api_?key|token)["']?\s*[:=]\s*["'][^"'\s${}]{6,}["']/i],
];
const RISKS = [
  ['Any website may call this API', /Access-Control-Allow-Origin["']?\s*[:,=]\s*["']?\*|cors\(\s*\)/i], ['Certificate checks are off', /rejectUnauthorized["']?\s*:\s*false|verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED.*0/],
  ['Debug mode is on', /\bDEBUG["']?\s*[:=]\s*["']?(true|1)\b/i], ['Runs text as code', /\beval\(|new Function\(/],
  ['SQL built from text', /(select|insert|update|delete)\b[^;\n]*(\$\{|["']\s*\+\s*\w|%s["']\s*%)/i], ['Weak hash', /\b(md5|sha1)\b\s*\(|createHash\(["'](md5|sha1)/i],
  ['Cookie without protection', /httpOnly["']?\s*:\s*false|secure["']?\s*:\s*false/i], ['Unencrypted address', /["']http:\/\/(?!localhost|127\.|0\.0\.0\.0)/i],
];
const SAFE_HEADERS = ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'referrer-policy'];

const hide = value => (value.length > 12 ? `${value.slice(0, 6)}…${value.slice(-2)}` : '…');

function scan({ source }) {
  if (!source.trim()) throw new Error('Paste code, settings or response headers.');
  const rows = [];
  lines(source).forEach((line, i) => {
    const secret = SECRETS.find(([, pattern]) => pattern.test(line));
    if (secret) rows.push(['High', secret[0], i + 1, hide(line.match(secret[1])[0])]);
    for (const [name, pattern] of RISKS) if (pattern.test(line)) rows.push(['Check', name, i + 1, secret ? '…' : line.trim().slice(0, 80)]);
  });
  if (/^(HTTP\/|content-type:|server:)/im.test(source)) {
    for (const header of SAFE_HEADERS) if (!new RegExp(`^${header}:`, 'im').test(source)) rows.push(['Check', 'Missing response header', '', header]);
  }
  if (!rows.length) return { rows: [['Result', 'None of the known patterns were found. This does not prove that the code is safe.']] };
  return {
    rows: rows.some(r => r[0] === 'High') ? [['Do this first', 'Replace every exposed secret at the service that issued it. Deleting it from the code is not enough, because it stays in the Git history.']] : [],
    table: { head: ['Level', 'Finding', 'Line', 'Text'], rows },
  };
}

// --- Rate limits ------------------------------------------------------------

function simulate({ algorithm, limit, seconds, rate, burst, duration }) {
  const max = number(limit, 'Limit', { min: 1, integer: true });
  const size = number(seconds, 'Window', { min: 0.1 });
  const perSecond = number(rate, 'Requests per second', { min: 0.1, max: 2000 });
  const length = number(duration, 'Duration', { min: 1, max: 600 });
  const extra = number(burst, 'Burst', { min: 0, max: 10000, integer: true });
  const times = [...Array(extra).fill(0), ...Array.from({ length: Math.floor(perSecond * length) }, (_, i) => i / perSecond)];

  let tokens = max;
  let last = 0;
  let accepted = [];
  let firstBlocked = null;
  let allowed = 0;
  const perWindow = new Map();
  for (const t of times) {
    let ok;
    const slot = Math.floor(t / size);
    if (algorithm === 'bucket') {
      tokens = Math.min(max, tokens + ((t - last) * max) / size);
      last = t;
      ok = tokens >= 1 - 1e-9;
      if (ok) tokens -= 1;
    } else {
      accepted = accepted.filter(at => (algorithm === 'fixed' ? Math.floor(at / size) === slot : at > t - size));
      ok = accepted.length < max;
      if (ok) accepted.push(t);
    }
    const counts = perWindow.get(slot) ?? [0, 0];
    counts[ok ? 0 : 1]++;
    perWindow.set(slot, counts);
    if (ok) allowed++;
    else firstBlocked ??= t;
  }
  return {
    rows: [
      ['Allowed', `${allowed} of ${times.length}`], ['Blocked (status 429)', `${times.length - allowed} (${round(((times.length - allowed) / times.length) * 100, 1)}%)`],
      ['First blocked after', firstBlocked === null ? 'Never' : `${round(firstBlocked)} seconds`], ['Steady rate that is never blocked', `${round(max / size)} per second`],
    ],
    table: { head: ['From second', 'Allowed', 'Blocked'], rows: [...perWindow].slice(0, 30).map(([slot, [a, b]]) => [round(slot * size), a, b]) },
  };
}

// --- Schedules and logs -----------------------------------------------------

async function checkRuns({ expression, log, tolerance, utc }) {
  const { CronExpressionParser } = await import('cron-parser');
  const runs = lines(log).filter(l => l.trim()).map(line => {
    const stamp = line.match(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d)?/)?.[0];
    if (!stamp) throw new Error(`No date like 2026-01-31 09:00 in: ${line.slice(0, 60)}`);
    return { at: new Date(stamp.replace(' ', 'T') + (utc ? 'Z' : '')).getTime(), failed: /fail|error|exit(ed)?( code)?[ :=]+[1-9]|timed? ?out/i.test(line), line };
  }).sort((a, b) => a.at - b.at);
  if (!runs.length) throw new Error('Paste one run per line, each with its start time.');

  const slack = number(tolerance, 'Allowed delay', { min: 0 }) * 60000;
  let schedule;
  try {
    schedule = CronExpressionParser.parse(expression, { currentDate: new Date(runs[0].at - slack - 1000), ...(utc && { tz: 'UTC' }) });
  } catch (e) {
    throw new Error(`This cron expression is not valid: ${e.message}`, { cause: e });
  }
  const missed = [];
  let expected = 0;
  const free = [...runs];
  for (; expected < 5000; expected++) {
    const due = schedule.next().getTime();
    if (due > runs.at(-1).at) break;
    const found = free.findIndex(run => run.at >= due - 60000 && run.at <= due + slack);
    if (found < 0) missed.push(due);
    else free.splice(found, 1);
  }
  const show = time => (utc ? new Date(time).toISOString().slice(0, 16).replace('T', ' ') : new Date(time).toLocaleString());
  const failed = runs.filter(run => run.failed);
  return {
    rows: [
      ['Runs in the log', String(runs.length)], ['Missed', missed.slice(0, 50).map(show).join('\n') || 'None'],
      ['Failed', failed.slice(0, 50).map(run => run.line.trim()).join('\n') || 'None'], ['Outside the schedule', free.slice(0, 50).map(run => show(run.at)).join('\n') || 'None'],
    ],
  };
}

const LEVEL = /\b(fatal|critical|error|exception|warn(?:ing)?|info|debug|trace)\b/i;
const sameShape = line => line
  .replace(/\d{4}-\d\d-\d\d[T ][\d:.,]+(Z|[+-]\d\d:?\d\d)?|\[?\d\d\/\w{3}\/\d{4}:[\d: +]+\]?/g, '')
  .replace(/[\da-f]{8}-[\da-f-]{27}/gi, '<id>').replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '<ip>').replace(/\b0x[\da-f]+\b|\b[\da-f]{16,}\b/gi, '<hex>')
  .replace(/\d+/g, '<n>').replace(/\s+/g, ' ').trim();

export function groupLog(source) {
  const groups = new Map();
  const levels = {};
  for (const line of lines(source)) {
    let level = line.match(LEVEL)?.[1].toLowerCase() ?? (/"\s5\d\d\s/.test(line) ? 'error' : null);
    if (!level) continue;
    level = { warning: 'warn', exception: 'error', critical: 'fatal' }[level] ?? level;
    levels[level] = (levels[level] ?? 0) + 1;
    if (!['error', 'fatal', 'warn'].includes(level)) continue;
    const shape = sameShape(line);
    const group = groups.get(shape) ?? { level, count: 0, first: line.trim(), last: '' };
    group.count++;
    group.last = line.match(/\d{4}-\d\d-\d\d[T ][\d:]+|\d\d:\d\d:\d\d/)?.[0] ?? '';
    groups.set(shape, group);
  }
  return { levels, groups: [...groups.values()].sort((a, b) => b.count - a.count) };
}

// --- Requests ---------------------------------------------------------------

async function sendRequest({ method, url, headers, body }) {
  let target;
  try {
    target = new URL(url.trim());
  } catch (e) {
    throw new Error('Enter a full address, starting with https://', { cause: e });
  }
  const sent = Object.fromEntries(lines(headers).filter(l => l.includes(':')).map(l => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
  const started = performance.now();
  let response;
  try {
    response = await fetch(target, { method, headers: sent, body: ['GET', 'HEAD'].includes(method) || !body ? undefined : body, signal: AbortSignal.timeout(30000) });
  } catch (e) {
    throw new Error(e.name === 'TimeoutError' ? 'No answer within 30 seconds.'
      : 'The request failed. The server may be down, or it may not allow calls from a browser (CORS). For such an API, use curl or Postman.', { cause: e });
  }
  const answer = await response.text();
  const ms = Math.round(performance.now() - started);
  let shown = answer;
  try {
    shown = JSON.stringify(JSON.parse(answer), null, 2);
  } catch { /* Not JSON: show it as it is. */ }
  return {
    rows: [
      ['Status', `${response.status} ${response.statusText}`.trim()], ['Time', `${ms} ms`], ['Size', `${toBytes(answer).length} bytes`],
      ['Headers', [...response.headers].map(([k, v]) => `${k}: ${v}`).join('\n') || 'None visible to the browser'], ['Body', shown.slice(0, 50000) || 'Empty'],
    ],
  };
}

export default [
  {
    id: 'api-tester', name: 'API tester', desc: 'Send a request and see status, time, headers and body', action: 'Send request', contacts: 'the address you enter',
    inputs: [
      select('method', 'Method', ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']), text('url', 'Address', 'https://api.github.com/zen'),
      area('headers', 'Headers, one per line', 'Accept: application/json', 3), area('body', 'Body', '', 6),
    ],
    run: sendRequest,
  },
  { id: 'api-monitor', name: 'API health monitor', desc: 'Watch uptime and speed of your APIs while the page is open', screen: true },
  {
    id: 'api-docs', name: 'API documentation generator', desc: 'Make Markdown docs from OpenAPI or from route code', file: 'api.md',
    sends: 'the text you paste', askLabel: 'Document with AI',
    inputs: [area('source', 'OpenAPI file (JSON or YAML), or your route code', 'openapi: 3.0.0\ninfo:\n  title: Shop API\n  version: "1.0"\npaths:\n  /orders/{id}:\n    get:\n      summary: Get one order\n      parameters:\n        - name: id\n          in: path\n          required: true\n          schema: { type: string }\n      responses:\n        "200": { description: The order }\n        "404": { description: Not found }', 18)],
    run: ({ source }) => openApiToMarkdown(source),
    ask: ({ source }) => ask('Write API documentation in Markdown for these endpoints: purpose, parameters, example request, example response and errors. Document only what is there, and mark anything you inferred.', { source }),
  },
  { id: 'webhook-inspector', name: 'Webhook inspector', desc: 'Get an address that records webhooks, then inspect and replay them', screen: true },
  {
    id: 'mock-api', name: 'API mock server', desc: 'Make a live address that returns the JSON you choose',
    inputs: [area('body', 'JSON to return', '{\n  "id": 1,\n  "name": "Asha"\n}', 10), num('status', 'Status', 200), num('delay', 'Delay in milliseconds (up to 5000)', 0)],
    run: ({ body, status, delay }) => {
      const mock = {
        b: parseJSON(body), s: number(status, 'Status', { min: 200, max: 599, integer: true }), d: number(delay, 'Delay', { min: 0, max: 5000, integer: true }),
      };
      const url = `${window.location.origin}/api/mock/${toUrlSafe(bytesToBase64(toBytes(JSON.stringify(mock))))}`;
      if (url.length > 8000) throw new Error('This JSON is too long. The response is stored in the address itself, so keep it under about 5 KB.');
      return { rows: [['Address', url], ['Try it', `fetch('${url}')\n  .then(r => r.json())\n  .then(console.log)`], ['Good to know', 'It answers any method from any website. The JSON is readable in the address, so do not put secrets in it.']] };
    },
  },
  {
    id: 'security-scanner', name: 'API security scanner', desc: 'Find exposed secrets and unsafe settings in code or headers',
    inputs: [area('source', 'Code, settings or response headers', 'const key = "AKIAIOSFODNN7EXAMPLE";\napp.use(cors());\nconst q = `SELECT * FROM users WHERE id = ${id}`;', 16, { open: '' })], run: scan,
  },
  {
    id: 'rate-limit-simulator', name: 'Rate limit simulator', desc: 'See how many requests a limit lets through',
    inputs: [
      select('algorithm', 'Type', [['fixed', 'Fixed window'], ['sliding', 'Sliding window'], ['bucket', 'Token bucket']]), num('limit', 'Requests allowed', 10), num('seconds', 'Per seconds', 1),
      num('rate', 'Requests sent per second', 12), num('burst', 'Extra requests at the start', 5), num('duration', 'For how many seconds', 5),
    ],
    run: simulate,
  },
  {
    id: 'api-diff', name: 'API response diff', desc: 'Compare two JSON responses and find breaking changes',
    inputs: [area('before', 'Old response', '{ "id": 1, "name": "Asha", "age": 30 }', 8), area('after', 'New response', '{ "id": "1", "name": "Asha", "email": "a@example.com" }', 8), check('values', 'Show changed values too', true)],
    run: ({ before, after, values }) => {
      const [a, b] = [flatten(parseJSON(before)), flatten(parseJSON(after))];
      const rows = [];
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!(key in b)) rows.push([key, 'Removed (breaking)', JSON.stringify(a[key]), '']);
        else if (!(key in a)) rows.push([key, 'Added', '', JSON.stringify(b[key])]);
        else if (typeName(a[key]) !== typeName(b[key])) rows.push([key, 'Type changed (breaking)', JSON.stringify(a[key]), JSON.stringify(b[key])]);
        else if (values && JSON.stringify(a[key]) !== JSON.stringify(b[key])) rows.push([key, 'Value changed', JSON.stringify(a[key]), JSON.stringify(b[key])]);
      }
      return rows.length ? { table: { head: ['Field', 'Change', 'Old', 'New'], rows } } : { rows: [['Result', 'No differences']] };
    },
  },
  {
    id: 'json-pro', name: 'JSON formatter pro', desc: 'Pick, rename, clean and flatten JSON',
    inputs: [
      area('source', 'JSON', '{ "user_name": "Asha", "roles": ["admin"], "nick_name": "", "home": { "zip_code": "411001" } }', 12), text('path', 'Only this part (optional)', '', 'home.zip_code or roles[0]'),
      select('change', 'Change', [['format', 'Format only'], ['sort', 'Sort keys'], ['camel', 'Keys to camelCase'], ['snake', 'Keys to snake_case'], ['clean', 'Remove empty values'], ['flat', 'Flatten']]), check('minify', 'Minify'),
    ],
    run: ({ source, path, change, minify }) => JSON.stringify(TRANSFORMS[change](pick(parseJSON(source), path)), null, minify ? 0 : 2),
  },
  {
    id: 'cron-monitor', name: 'Cron job monitor', desc: 'Find missed and failed runs of a scheduled job',
    inputs: [
      text('expression', 'Cron expression', '0 9 * * *'), area('log', 'Run log, one run per line', '2026-01-01 09:00 ok\n2026-01-02 09:01 failed: timeout\n2026-01-04 09:00 ok', 10, { open: '.log,.txt,.csv' }),
      num('tolerance', 'Allowed delay in minutes', 5), check('utc', 'Times are in UTC', true),
    ],
    run: checkRuns,
  },
  {
    id: 'log-analyzer', name: 'Server log analyzer', desc: 'Group a huge log into a short list of errors',
    sends: 'the 40 most common error groups, with one real line for each', askLabel: 'Explain errors with AI',
    inputs: [area('log', 'Log', '2026-01-01 10:00:01 INFO Server started\n2026-01-01 10:02:11 ERROR Timeout after 3000 ms for user 42\n2026-01-01 10:03:40 ERROR Timeout after 3000 ms for user 77\n2026-01-01 10:04:02 WARN Memory at 91%', 16, { open: '.log,.txt' })],
    run: ({ log }) => {
      const { levels, groups } = groupLog(log);
      if (!Object.keys(levels).length) throw new Error('No lines with a level such as ERROR or WARN were found.');
      return {
        rows: [['Lines by level', Object.entries(levels).map(([level, n]) => `${level}: ${n}`).join(', ')]],
        table: groups.length ? { head: ['Times', 'Level', 'First example', 'Last seen'], rows: groups.slice(0, 50).map(g => [g.count, g.level, g.first.slice(0, 300), g.last]) } : undefined,
      };
    },
    ask: ({ log }) => {
      const { groups } = groupLog(log);
      if (!groups.length) throw new Error('No errors or warnings to explain.');
      return ask('Explain these grouped server errors to a developer. For each important one give the likely cause, how to confirm it and a suggested fix. Start with the most urgent. Say when the log is not enough to know.',
        { errors: groups.slice(0, 40).map(g => `${g.count} times: ${g.first.slice(0, 500)}`).join('\n') });
    },
  },
];
