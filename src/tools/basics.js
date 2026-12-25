// General tools that creators use often: captions, colors and QR codes.
import { area, lines, splitWords, text, toBytes } from './helpers.js';

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const INVISIBLE = {
  '\u00a0': 'No-break space', '\u00ad': 'Soft hyphen', '\u200b': 'Zero-width space', '\u200c': 'Zero-width non-joiner',
  '\u200d': 'Zero-width joiner', '\u200e': 'Left-to-right mark', '\u200f': 'Right-to-left mark', '\u2028': 'Line separator',
  '\u2029': 'Paragraph separator', '\u202a': 'Left-to-right embedding', '\u202b': 'Right-to-left embedding',
  '\u202c': 'Pop directional formatting', '\u202d': 'Left-to-right override', '\u202e': 'Right-to-left override',
  '\u2060': 'Word joiner', '\u2066': 'Left-to-right isolate', '\u2067': 'Right-to-left isolate',
  '\u2068': 'First strong isolate', '\u2069': 'Pop directional isolate', '\ufeff': 'Byte order mark',
};

function parseColor(source) {
  const s = source.trim().toLowerCase();
  const hex = s.match(/^#?([\da-f]{3}|[\da-f]{6})$/)?.[1];
  if (hex) return (hex.length === 3 ? [...hex].map(c => c + c) : hex.match(/../g)).map(h => parseInt(h, 16));

  const parts = s.match(/^(rgb|hsl)\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%?[\s,]+([\d.]+)%?\s*\)$/);
  const [a, b, c] = parts ? parts.slice(2).map(Number) : [NaN];
  if (!parts || [a, b, c].some(Number.isNaN)) throw new Error(`"${source}" is not a color. Use #1f4b7a, rgb(31, 75, 122) or hsl(211, 59%, 30%).`);
  if (parts[1] === 'rgb') {
    if (Math.max(a, b, c) > 255 || a < 0) throw new Error('RGB values go from 0 to 255.');
    return [a, b, c].map(Math.round);
  }
  if (Math.max(b, c) > 100) throw new Error('Saturation and lightness go from 0% to 100%.');
  const [hue, sat, light] = [((a % 360) + 360) % 360, b / 100, c / 100];
  const channel = (n) => {
    const k = (n + hue / 30) % 12;
    return light - sat * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)].map(v => Math.round(v * 255));
}

const colorHex = (rgb) => `#${rgb.map(v => v.toString(16).padStart(2, '0')).join('')}`;

function colorHSL(rgb) {
  const [r, g, b] = rgb.map(v => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return `hsl(${Math.round(h * 60) % 360}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function luminance(rgb) {
  const [r, g, b] = rgb.map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export default [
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
    id: 'case-converter', name: 'Case converter', desc: 'Title Case, Sentence case, UPPERCASE and more',
    inputs: [text('source', 'Text', 'my best editing tips')],
    run: ({ source }) => {
      const words = splitWords(source).map(w => w.toLowerCase());
      if (!words.length) throw new Error('Enter some text.');
      return {
        rows: [
          ['Title Case', words.map(capital).join(' ')],
          ['Sentence case', capital(words.join(' '))],
          ['UPPERCASE', words.join(' ').toUpperCase()],
          ['lowercase', words.join(' ')],
          ['#HashtagCase', `#${words.map(capital).join('')}`],
          ['camelCase', words[0] + words.slice(1).map(capital).join('')],
          ['snake_case', words.join('_')],
          ['kebab-case', words.join('-')],
        ],
      };
    },
  },
  {
    id: 'invisible-characters', name: 'Invisible character finder', desc: 'Find hidden characters in captions and bios, and remove them',
    inputs: [area('source', 'Text', 'Link in bio\u00a0👇\u200b')],
    run: ({ source }) => {
      const rows = lines(source).flatMap((line, l) => [...line].flatMap((c, i) => {
        if (!INVISIBLE[c]) return [];
        const code = c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
        return [[`Line ${l + 1}, character ${i + 1}`, `${INVISIBLE[c]} (U+${code})`]];
      }));
      if (!rows.length) return 'No invisible characters found.';
      // Joiners (U+200C, U+200D) stay: emoji and several scripts need them.
      const clean = source.replace(/\u00a0/g, ' ').replace(/[\u00ad\u200b\u200e\u200f\u2028-\u202e\u2060\u2066-\u2069\ufeff]/g, '');
      return { rows: [...rows, ['Cleaned text', clean]] };
    },
  },
  {
    id: 'color-converter', name: 'Color converter', desc: 'Convert brand colors between HEX, RGB and HSL',
    inputs: [text('source', 'Color', '#1f4b7a')],
    run: ({ source }) => {
      const rgb = parseColor(source);
      const color = contrast(rgb, [255, 255, 255]) > contrast(rgb, [0, 0, 0]) ? '#ffffff' : '#000000';
      return { rows: [['HEX', colorHex(rgb)], ['RGB', `rgb(${rgb.join(', ')})`], ['HSL', colorHSL(rgb)]], sample: { color, background: colorHex(rgb) } };
    },
  },
  {
    id: 'contrast-checker', name: 'Contrast checker', desc: 'Check that text on a thumbnail or graphic is easy to read',
    inputs: [text('color', 'Text color', '#586271'), text('background', 'Background', '#ffffff')],
    run: (values) => {
      const color = parseColor(values.color);
      const background = parseColor(values.background);
      const ratio = contrast(color, background);
      const grade = (min) => (ratio >= min ? 'Pass' : 'Fail');
      return {
        rows: [
          ['Ratio', `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`],
          ['Normal text, AA (4.5)', grade(4.5)], ['Normal text, AAA (7)', grade(7)],
          ['Large text, AA (3)', grade(3)], ['Large text, AAA (4.5)', grade(4.5)],
        ],
        sample: { color: colorHex(color), background: colorHex(background) },
      };
    },
  },
  {
    id: 'qr-code', name: 'QR code generator', desc: 'Make a QR code for your link, channel or store',
    inputs: [area('source', 'Link or text', 'https://example.com', 3)],
    run: async ({ source }) => {
      if (!source.trim()) throw new Error('Enter a link or some text.');
      const { default: QRCode } = await import('qrcode');
      return { rows: [], image: await QRCode.toDataURL(source.trim(), { width: 480, margin: 2 }) };
    },
  },
];
