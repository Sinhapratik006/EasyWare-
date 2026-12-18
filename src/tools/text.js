import { area, check, lines, select, slugify, splitWords, text, toBytes } from './helpers.js';

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const INVISIBLE = {
  '\u00a0': 'No-break space', '\u00ad': 'Soft hyphen', '\u200b': 'Zero-width space', '\u200c': 'Zero-width non-joiner',
  '\u200d': 'Zero-width joiner', '\u200e': 'Left-to-right mark', '\u200f': 'Right-to-left mark', '\u2028': 'Line separator',
  '\u2029': 'Paragraph separator', '\u202a': 'Left-to-right embedding', '\u202b': 'Right-to-left embedding',
  '\u202c': 'Pop directional formatting', '\u202d': 'Left-to-right override', '\u202e': 'Right-to-left override',
  '\u2060': 'Word joiner', '\u2066': 'Left-to-right isolate', '\u2067': 'Right-to-left isolate',
  '\u2068': 'First strong isolate', '\u2069': 'Pop directional isolate', '\ufeff': 'Byte order mark',
};

function compile(pattern, flags) {
  try {
    return new RegExp(pattern, flags);
  } catch (e) {
    throw new Error(e.message, { cause: e });
  }
}

export default [
  {
    id: 'text-compare', name: 'Text compare', desc: 'Show the differences between two texts',
    inputs: [area('before', 'Original', 'port: 80\nhost: localhost\ndebug: true', 8), area('after', 'Changed', 'port: 8080\nhost: localhost', 8)],
    run: async ({ before, after }) => {
      const { diffLines } = await import('diff');
      const end = (s) => (s.endsWith('\n') ? s : `${s}\n`);
      const parts = diffLines(end(before), end(after));
      if (parts.every(p => !p.added && !p.removed)) return 'The texts are the same.';
      return parts.map(p => {
        const mark = p.added ? '+' : p.removed ? '-' : ' ';
        return lines(p.value.replace(/\n$/, '')).map(l => `${mark} ${l}`).join('\n');
      }).join('\n');
    },
  },
  {
    id: 'regex-tester', name: 'Regex tester', desc: 'Test a JavaScript regular expression',
    inputs: [text('pattern', 'Pattern', '(\\w+)@(\\w+\\.\\w+)'), text('flags', 'Flags', 'g'), area('source', 'Test text', 'Contact asha@example.com or ravi@test.org', 6)],
    run: ({ pattern, flags, source }) => {
      if (!pattern) throw new Error('Enter a pattern.');
      const all = flags.includes('g');
      const matches = [...source.matchAll(compile(pattern, all ? flags : `${flags}g`))].slice(0, all ? 500 : 1);
      if (!matches.length) return 'No matches.';
      return {
        rows: matches.map((m, i) => [
          `Match ${i + 1}, position ${m.index}`,
          [m[0], ...m.slice(1).map((g, j) => `Group ${j + 1}: ${g ?? '(empty)'}`)].join('\n'),
        ]),
      };
    },
  },
  {
    id: 'find-replace', name: 'Find and replace', desc: 'Replace text, with optional regex',
    inputs: [text('find', 'Find', 'foo'), text('replace', 'Replace with', 'bar'), check('regex', 'Use a regular expression'), check('ignoreCase', 'Ignore case'), area('source', 'Text', 'foo = foo + 1')],
    run: ({ find, replace, regex, ignoreCase, source }) => {
      if (!find) return source;
      const pattern = regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return source.replace(compile(pattern, ignoreCase ? 'gi' : 'g'), regex ? replace : () => replace);
    },
  },
  {
    id: 'case-converter', name: 'Case converter', desc: 'camelCase, snake_case, kebab-case and more',
    inputs: [text('source', 'Name', 'user profile image URL')],
    run: ({ source }) => {
      const words = splitWords(source).map(w => w.toLowerCase());
      if (!words.length) throw new Error('Enter some text.');
      return {
        rows: [
          ['camelCase', words[0] + words.slice(1).map(capital).join('')],
          ['PascalCase', words.map(capital).join('')],
          ['snake_case', words.join('_')],
          ['CONSTANT_CASE', words.join('_').toUpperCase()],
          ['kebab-case', words.join('-')],
          ['Title Case', words.map(capital).join(' ')],
          ['Sentence case', capital(words.join(' '))],
        ],
      };
    },
  },
  {
    id: 'line-tools', name: 'Line sorter', desc: 'Sort, reverse or remove duplicate lines',
    inputs: [
      select('order', 'Order', [['az', 'A to Z'], ['za', 'Z to A'], ['number', 'By number'], ['reverse', 'Reverse'], ['keep', 'Keep order']]),
      check('unique', 'Remove duplicates', true),
      check('trim', 'Trim and drop empty lines', true),
      area('source', 'Lines', 'pear\napple\nfig\napple'),
    ],
    run: ({ order, unique, trim, source }) => {
      let list = lines(source);
      if (trim) list = list.map(l => l.trim()).filter(Boolean);
      if (unique) list = [...new Set(list)];
      if (order === 'az') list.sort((a, b) => a.localeCompare(b));
      if (order === 'za') list.sort((a, b) => b.localeCompare(a));
      if (order === 'number') list.sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
      if (order === 'reverse') list.reverse();
      return list.join('\n');
    },
  },
  {
    id: 'text-counter', name: 'Text counter', desc: 'Characters, words, bytes and reading time',
    inputs: [area('source', 'Text', 'The quick brown fox jumps over the lazy dog.')],
    run: ({ source }) => {
      const words = source.trim() ? source.trim().split(/\s+/).length : 0;
      return {
        rows: [
          ['Characters', String([...source].length)],
          ['Without spaces', String([...source.replace(/\s/g, '')].length)],
          ['Words', String(words)],
          ['Lines', String(source ? lines(source).length : 0)],
          ['UTF-8 bytes', String(toBytes(source).length)],
          ['Reading time', `${words ? Math.max(1, Math.round(words / 220)) : 0} min`],
        ],
      };
    },
  },
  {
    id: 'slug-generator', name: 'Slug generator', desc: 'Make clean URL slugs, one per line',
    inputs: [area('source', 'Titles', 'How to Deploy Next.js in 5 Minutes!\nCafé & Résumé tips', 5)],
    run: ({ source }) => lines(source).map(slugify).join('\n'),
  },
  {
    id: 'invisible-characters', name: 'Invisible character finder', desc: 'Find hidden characters that break code',
    inputs: [area('source', 'Text', 'const total\u00a0= 5;\u200b')],
    run: ({ source }) => {
      const rows = lines(source).flatMap((line, l) => [...line].flatMap((c, i) => {
        if (!INVISIBLE[c]) return [];
        const code = c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
        return [[`Line ${l + 1}, column ${i + 1}`, `${INVISIBLE[c]} (U+${code})`]];
      }));
      if (!rows.length) return 'No invisible characters found.';
      // Joiners (U+200C, U+200D) stay: emoji and several scripts need them.
      const clean = source.replace(/\u00a0/g, ' ').replace(/[\u00ad\u200b\u200e\u200f\u2028-\u202e\u2060\u2066-\u2069\ufeff]/g, '');
      return { rows: [...rows, ['Cleaned text', clean]] };
    },
  },
  {
    id: 'markdown-to-html', name: 'Markdown to HTML', desc: 'Convert Markdown into HTML source',
    inputs: [area('source', 'Markdown', '# Release 1.2\n\n- Faster **search**\n- Fixed `login` bug')],
    run: async ({ source }) => (await (await import('marked')).marked.parse(source)).trim(),
  },
];
