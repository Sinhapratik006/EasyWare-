// Reads CREATE TABLE statements for the database visualizer.

const name = source => source.replace(/["`[\]]/g, '').split('.').pop();

// Splits on commas that are not inside brackets or quotes.
function splitColumns(body) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let current = '';
  for (const char of body) {
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === "'" || char === '"' || char === '`') quote = char;
    else if (char === '(') depth++;
    else if (char === ')') depth--;
    if (char === ',' && !depth && !quote) {
      parts.push(current.trim());
      current = '';
    } else current += char;
  }
  return [...parts, current.trim()].filter(Boolean);
}

function bodyAt(source, open) {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '(') depth++;
    else if (source[i] === ')' && --depth === 0) return source.slice(open + 1, i);
  }
  throw new Error('A bracket in a CREATE TABLE statement is never closed.');
}

const IDENT = '(?:["`[]?[\\w$ ]+["`\\]]?\\.)?["`[]?[\\w$]+["`\\]]?';
const keyList = source => source.split(',').map(part => name(part.trim()));

export function parseSchema(sql) {
  const source = sql.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const tables = [];
  const links = [];

  const addForeignKey = (from, text) => {
    const match = text.match(new RegExp(`FOREIGN\\s+KEY\\s*\\(([^)]+)\\)\\s*REFERENCES\\s+(${IDENT})\\s*(?:\\(([^)]+)\\))?`, 'i'));
    if (match) links.push({ from, column: keyList(match[1])[0], to: name(match[2]), target: match[3] && keyList(match[3])[0] });
  };

  for (const match of source.matchAll(new RegExp(`CREATE\\s+(?:TEMP(?:ORARY)?\\s+)?TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?(${IDENT})\\s*\\(`, 'gi'))) {
    const table = { name: name(match[1]), columns: [] };
    let keys = [];
    for (const part of splitColumns(bodyAt(source, match.index + match[0].length - 1))) {
      const primary = part.match(/^(?:CONSTRAINT\s+\S+\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i);
      if (primary) keys = keyList(primary[1]);
      else if (/^(CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY/i.test(part)) addForeignKey(table.name, part);
      else if (!/^(CONSTRAINT|UNIQUE|CHECK|EXCLUDE|KEY|INDEX|FULLTEXT|SPATIAL)\b/i.test(part)) {
        const column = part.match(/^(["`[]?[\w$]+["`\]]?)\s*([\w]+(?:\s*\([^)]*\))?)?/);
        if (!column) continue;
        const reference = part.match(new RegExp(`\\bREFERENCES\\s+(${IDENT})\\s*(?:\\(([^)]+)\\))?`, 'i'));
        table.columns.push({ name: name(column[1]), type: (column[2] ?? '').toLowerCase(), primary: /\bPRIMARY\s+KEY\b/i.test(part) });
        if (reference) links.push({ from: table.name, column: name(column[1]), to: name(reference[1]), target: reference[2] && keyList(reference[2])[0] });
      }
    }
    for (const column of table.columns) column.primary ||= keys.includes(column.name);
    tables.push(table);
  }

  for (const match of source.matchAll(new RegExp(`ALTER\\s+TABLE\\s+(?:ONLY\\s+)?(${IDENT})([^;]*FOREIGN\\s+KEY[^;]*)`, 'gi'))) addForeignKey(name(match[1]), match[2]);
  return { tables, links: links.filter(link => tables.some(t => t.name === link.to) && tables.some(t => t.name === link.from)) };
}
