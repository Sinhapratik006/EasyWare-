import { area, base64ToText, bytesToBase64, check, num, number, parseJSON, select, text, toBytes, toHex, toUrlSafe } from './helpers.js';

const direction = select('mode', 'Action', [['encode', 'Encode'], ['decode', 'Decode']]);
const HASHES = ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'];
const CHARSETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?',
};
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®', hellip: '…', mdash: '—', ndash: '–' };

const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

// Uniform random index; rejection sampling avoids modulo bias.
function randomIndex(max) {
  const limit = Math.floor(2 ** 32 / max) * max;
  let n;
  do {
    [n] = crypto.getRandomValues(new Uint32Array(1));
  } while (n >= limit);
  return n % max;
}

function uuid(version) {
  const b = randomBytes(16);
  if (version === 7) {
    let time = Date.now();
    for (let i = 5; i >= 0; i--) {
      b[i] = time % 256;
      time = Math.floor(time / 256);
    }
  }
  b[6] = (b[6] & 0x0f) | (version << 4);
  b[8] = (b[8] & 0x3f) | 0x80;
  return toHex(b).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

export default [
  {
    id: 'base64', name: 'Base64 encoder / decoder', desc: 'Encode and decode UTF-8 text',
    inputs: [direction, area('source', 'Text or Base64', 'Hello, world'), check('urlSafe', 'URL-safe output')],
    run: ({ source, mode, urlSafe }) => {
      if (mode === 'decode') return base64ToText(source);
      const result = bytesToBase64(toBytes(source));
      return urlSafe ? toUrlSafe(result) : result;
    },
  },
  {
    id: 'url-encoder', name: 'URL encoder / decoder', desc: 'Escape text for use in a URL',
    inputs: [direction, area('source', 'Text', 'name=Asha Patil&city=Pune')],
    run: ({ source, mode }) => {
      if (mode === 'encode') return encodeURIComponent(source);
      try {
        return decodeURIComponent(source.replace(/\+/g, ' '));
      } catch {
        throw new Error('This text has an invalid % escape.');
      }
    },
  },
  {
    id: 'html-entities', name: 'HTML entity encoder', desc: 'Escape and unescape HTML characters',
    inputs: [direction, area('source', 'Text', '<a href="/">Home & away</a>')],
    run: ({ source, mode }) => {
      if (mode === 'encode') return source.replace(/[&<>"']/g, c => ESCAPES[c]);
      return source.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
        if (name) return ENTITIES[name] ?? all;
        const code = hex ? parseInt(hex, 16) : Number(dec);
        return code <= 0x10ffff ? String.fromCodePoint(code) : all;
      });
    },
  },
  {
    id: 'jwt-decoder', name: 'JWT decoder', desc: 'Read a token. The signature is not verified',
    inputs: [area('token', 'Token', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c', 6)],
    run: ({ token }) => {
      const parts = token.trim().replace(/^Bearer\s+/i, '').split('.');
      if (parts.length !== 3) throw new Error('A JWT has three parts separated by dots.');
      const [header, payload] = parts.slice(0, 2).map(p => parseJSON(base64ToText(p)));
      const date = (seconds) => new Date(seconds * 1000).toUTCString();
      const rows = [['Header', JSON.stringify(header, null, 2)], ['Payload', JSON.stringify(payload, null, 2)]];
      if (payload?.iat) rows.push(['Issued', date(payload.iat)]);
      if (payload?.exp) rows.push([payload.exp * 1000 < Date.now() ? 'Expired' : 'Expires', date(payload.exp)]);
      return { rows };
    },
  },
  {
    id: 'hash-generator', name: 'Hash generator', desc: 'SHA-1, SHA-256, SHA-384 and SHA-512',
    inputs: [area('source', 'Text', 'Hello, world', 6)],
    run: async ({ source }) => ({
      rows: await Promise.all(HASHES.map(async name =>
        [name, toHex(new Uint8Array(await crypto.subtle.digest(name, toBytes(source))))])),
    }),
  },
  {
    id: 'hmac-generator', name: 'HMAC generator', desc: 'Sign text, for example to test webhooks',
    inputs: [area('source', 'Message', '{"event":"ping"}', 6), text('secret', 'Secret', 'my-secret'), select('hash', 'Algorithm', HASHES)],
    run: async ({ source, secret, hash }) => {
      if (!secret) throw new Error('Enter a secret.');
      const key = await crypto.subtle.importKey('raw', toBytes(secret), { name: 'HMAC', hash }, false, ['sign']);
      const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, toBytes(source)));
      return { rows: [['Hex', toHex(signature)], ['Base64', bytesToBase64(signature)]] };
    },
  },
  {
    id: 'uuid-generator', name: 'UUID generator', desc: 'Random (v4) or time-ordered (v7) IDs', generate: true,
    inputs: [select('version', 'Version', [['4', 'v4 – random'], ['7', 'v7 – time-ordered']]), num('count', 'How many', 5)],
    run: ({ version, count }) => {
      const length = number(count, 'How many', { min: 1, max: 1000, integer: true });
      return Array.from({ length }, () => uuid(Number(version))).join('\n');
    },
  },
  {
    id: 'password-generator', name: 'Password generator', desc: 'Strong random passwords', generate: true,
    inputs: [num('length', 'Length', 20), check('lower', 'Lowercase', true), check('upper', 'Uppercase', true), check('digits', 'Digits', true), check('symbols', 'Symbols', true)],
    run: (values) => {
      const length = number(values.length, 'Length', { min: 8, max: 256, integer: true });
      const sets = Object.keys(CHARSETS).filter(k => values[k]).map(k => CHARSETS[k]);
      if (!sets.length) throw new Error('Choose at least one kind of character.');
      const all = sets.join('');
      let password;
      do {
        password = Array.from({ length }, () => all[randomIndex(all.length)]).join('');
      } while (!sets.every(set => [...password].some(c => set.includes(c))));
      return password;
    },
  },
  {
    id: 'token-generator', name: 'Secret key generator', desc: 'Random keys for sessions and API secrets', generate: true,
    inputs: [num('size', 'Size in bytes', 32)],
    run: ({ size }) => {
      const key = randomBytes(number(size, 'Size', { min: 8, max: 1024, integer: true }));
      const base64 = bytesToBase64(key);
      return { rows: [['Hex', toHex(key)], ['Base64', base64], ['Base64, URL-safe', toUrlSafe(base64)]] };
    },
  },
  {
    id: 'basic-auth', name: 'Basic auth header', desc: 'Build an HTTP Authorization header',
    inputs: [text('user', 'Username', 'admin'), text('password', 'Password', 'secret')],
    run: ({ user, password }) => {
      if (user.includes(':')) throw new Error('The username cannot contain a colon.');
      return `Authorization: Basic ${bytesToBase64(toBytes(`${user}:${password}`))}`;
    },
  },
];
