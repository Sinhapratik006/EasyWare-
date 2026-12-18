import { area, check, lines, parseJSON, select, text } from './helpers.js';

const SAMPLE = '{"id":1,"name":"Asha","roles":["admin","dev"],"address":{"city":"Pune","zip":"411001"}}';
const SAMPLE_LIST = '[{"id":1,"name":"Asha","city":"Pune"},{"id":2,"name":"Ravi","city":"Delhi, NCR"}]';
const SAMPLE_CSV = 'id,name,city\n1,Asha,Pune\n2,Ravi,"Delhi, NCR"';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(k => [k, sortKeys(value[k])]));
}

export function parseCSV(source, delimiter = ',') {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endCell = () => { row.push(cell); cell = ''; };
  const endRow = () => {
    endCell();
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };

  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (quoted) throw new Error('A quoted value is never closed.');
  endRow();
  if (!rows.length) throw new Error('Enter some CSV.');
  return rows;
}

function toCSV(items) {
  if (!Array.isArray(items) || !items.length || !items.every(isObject)) throw new Error('Enter a JSON array of objects.');
  const keys = [...new Set(items.flatMap(Object.keys))];
  const cell = (v) => {
    const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.map(cell), ...items.map(item => keys.map(k => cell(item[k])))].map(r => r.join(',')).join('\n');
}

function toTypeScript(root, rootName) {
  const output = [];
  const used = new Set();

  const typeName = (key) => {
    const base = key.replace(/[^A-Za-z0-9]+(.)?/g, (_, c) => (c || '').toUpperCase()).replace(/^[^A-Za-z]+/, '') || 'Item';
    const name = base[0].toUpperCase() + base.slice(1);
    let unique = name;
    for (let i = 2; used.has(unique); i++) unique = name + i;
    used.add(unique);
    return unique;
  };

  // One type covering all the given sample values.
  const describe = (values, key) => {
    const objects = values.filter(isObject);
    const arrays = values.filter(Array.isArray);
    const types = values.filter(v => v === null || typeof v !== 'object').map(v => (v === null ? 'null' : typeof v));
    if (objects.length) types.unshift(addInterface(objects, key));
    if (arrays.length) {
      const items = arrays.flat();
      const inner = items.length ? describe(items, `${key}Item`) : 'unknown';
      types.unshift(inner.includes(' | ') ? `(${inner})[]` : `${inner}[]`);
    }
    return [...new Set(types)].join(' | ');
  };

  const addInterface = (objects, key) => {
    const name = typeName(key);
    const slot = output.push('') - 1;
    const fields = [...new Set(objects.flatMap(Object.keys))].map(k => {
      const present = objects.filter(o => Object.hasOwn(o, k));
      const label = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
      return `  ${label}${present.length < objects.length ? '?' : ''}: ${describe(present.map(o => o[k]), k)};`;
    });
    output[slot] = `export interface ${name} {\n${fields.join('\n')}\n}`;
    return name;
  };

  if (isObject(root)) {
    addInterface([root], rootName);
  } else {
    const name = typeName(rootName);
    output.unshift(`export type ${name} = ${describe([root], rootName)};`);
  }
  return output.join('\n\n');
}

function toSchema(value) {
  if (value === null) return { type: 'null' };
  if (Array.isArray(value)) {
    const options = [...new Map(value.map(v => {
      const schema = toSchema(v);
      return [JSON.stringify(schema), schema];
    })).values()];
    return { type: 'array', ...(options.length && { items: options.length === 1 ? options[0] : { anyOf: options } }) };
  }
  if (isObject(value)) {
    return {
      type: 'object',
      properties: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toSchema(v)])),
      required: Object.keys(value),
    };
  }
  if (typeof value === 'number') return { type: Number.isInteger(value) ? 'integer' : 'number' };
  return { type: typeof value };
}

function formatXML(source) {
  const tokens = (source.match(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<(?:"[^"]*"|'[^']*'|[^'">])+>|[^<]+|</g) || [])
    .map(t => t.trim()).filter(Boolean);
  const stack = [];
  const out = [];
  const add = (s) => out.push('  '.repeat(stack.length) + s);
  const isOpening = (t) => /^<[^!?/]/.test(t) && !t.endsWith('/>');

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === '<') throw new Error('A tag is not closed with ">".');
    if (token.startsWith('</')) {
      const name = token.slice(2, -1).trim();
      const open = stack.pop();
      if (open !== name) throw new Error(`Found </${name}> but expected ${open ? `</${open}>` : 'no closing tag'}.`);
      add(token);
    } else if (isOpening(token)) {
      const name = token.match(/^<([^\s>]+)/)[1];
      const close = `</${name}>`;
      if (tokens[i + 1] === close) {
        add(token + close);
        i += 1;
      } else if (tokens[i + 1]?.[0] !== '<' && tokens[i + 2] === close) {
        add(token + tokens[i + 1] + close);
        i += 2;
      } else {
        add(token);
        stack.push(name);
      }
    } else {
      add(token);
    }
  }
  if (stack.length) throw new Error(`<${stack.at(-1)}> is never closed.`);
  if (!out.length) throw new Error('Enter some XML.');
  return out.join('\n');
}

export default [
  {
    id: 'json-formatter', name: 'JSON formatter', desc: 'Format, minify and validate JSON',
    inputs: [
      area('source', 'JSON', SAMPLE),
      select('indent', 'Output', [['2', '2 spaces'], ['4', '4 spaces'], ['tab', 'Tabs'], ['0', 'Minified']]),
      check('sort', 'Sort keys'),
    ],
    run: ({ source, indent, sort }) => {
      const value = parseJSON(source);
      return JSON.stringify(sort ? sortKeys(value) : value, null, indent === 'tab' ? '\t' : Number(indent));
    },
  },
  {
    id: 'json-to-yaml', name: 'JSON to YAML', desc: 'Convert JSON into YAML',
    inputs: [area('source', 'JSON', SAMPLE)],
    run: async ({ source }) => (await import('yaml')).stringify(parseJSON(source)).trimEnd(),
  },
  {
    id: 'yaml-to-json', name: 'YAML to JSON', desc: 'Convert and validate YAML',
    inputs: [area('source', 'YAML', 'service: api\nreplicas: 3\nports:\n  - 80\n  - 443')],
    run: async ({ source }) => JSON.stringify((await import('yaml')).parse(source), null, 2) ?? 'null',
  },
  {
    id: 'json-to-csv', name: 'JSON to CSV', desc: 'Turn an array of objects into CSV',
    inputs: [area('source', 'JSON array', SAMPLE_LIST)],
    run: ({ source }) => toCSV(parseJSON(source)),
  },
  {
    id: 'csv-to-json', name: 'CSV to JSON', desc: 'Turn CSV with a header row into JSON',
    inputs: [area('source', 'CSV', SAMPLE_CSV), select('delimiter', 'Separator', [[',', 'Comma'], [';', 'Semicolon'], ['\t', 'Tab']])],
    run: ({ source, delimiter }) => {
      const [header, ...rows] = parseCSV(source, delimiter);
      return JSON.stringify(rows.map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? '']))), null, 2);
    },
  },
  {
    id: 'json-to-typescript', name: 'JSON to TypeScript', desc: 'Generate interfaces from sample JSON',
    inputs: [area('source', 'JSON', SAMPLE), text('name', 'Root type name', 'User')],
    run: ({ source, name }) => toTypeScript(parseJSON(source), name.trim() || 'Root'),
  },
  {
    id: 'json-schema', name: 'JSON Schema generator', desc: 'Draft a schema from sample JSON',
    inputs: [area('source', 'JSON', SAMPLE)],
    run: ({ source }) => JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...toSchema(parseJSON(source)) }, null, 2),
  },
  {
    id: 'sql-formatter', name: 'SQL formatter', desc: 'Indent and tidy SQL queries',
    inputs: [
      area('source', 'SQL', 'select u.id, u.name, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = true group by u.id, u.name order by orders desc limit 10'),
      select('language', 'Dialect', [['sql', 'Standard SQL'], ['postgresql', 'PostgreSQL'], ['mysql', 'MySQL'], ['sqlite', 'SQLite'], ['transactsql', 'SQL Server'], ['bigquery', 'BigQuery']]),
      select('keywordCase', 'Keywords', [['upper', 'Uppercase'], ['lower', 'Lowercase'], ['preserve', 'Keep as typed']]),
    ],
    run: async ({ source, language, keywordCase }) => (await import('sql-formatter')).format(source, { language, keywordCase }),
  },
  {
    id: 'xml-formatter', name: 'XML formatter', desc: 'Indent XML and find unclosed tags',
    inputs: [area('source', 'XML', '<note><to>Asha</to><from>Ravi</from><body priority="high">Deploy at 5</body></note>')],
    run: ({ source }) => formatXML(source),
  },
  {
    id: 'env-to-json', name: '.env to JSON', desc: 'Convert environment files to JSON',
    inputs: [area('source', '.env file', '# Database\nDB_HOST=localhost\nDB_PORT=5432\nexport API_KEY="abc 123"')],
    run: ({ source }) => {
      const entries = lines(source).map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(line => {
        const match = line.match(/^(?:export\s+)?([\w.-]+)\s*=\s*(.*)$/);
        if (!match) throw new Error(`Cannot read this line: ${line}`);
        const quoted = match[2].match(/^(["'])(.*)\1(?:\s+#.*)?$/);
        return [match[1], quoted ? quoted[2] : match[2].replace(/\s+#.*$/, '')];
      });
      return JSON.stringify(Object.fromEntries(entries), null, 2);
    },
  },
  {
    id: 'markdown-table', name: 'Markdown table generator', desc: 'Turn CSV into a Markdown table',
    inputs: [area('source', 'CSV', SAMPLE_CSV)],
    run: ({ source }) => {
      const rows = parseCSV(source).map(r => r.map(c => c.replace(/\|/g, '\\|').replace(/\n/g, '<br>')));
      const columns = Math.max(...rows.map(r => r.length));
      const widths = Array.from({ length: columns }, (_, i) => Math.max(3, ...rows.map(r => (r[i] || '').length)));
      const format = (r) => `| ${widths.map((w, i) => (r[i] || '').padEnd(w)).join(' | ')} |`;
      return [format(rows[0]), `| ${widths.map(w => '-'.repeat(w)).join(' | ')} |`, ...rows.slice(1).map(format)].join('\n');
    },
  },
];
