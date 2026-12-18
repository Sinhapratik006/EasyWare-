import { area, bytesToBase64, num, number, round, search, select, text, toBytes } from './helpers.js';

// "code description" lines → [code, description] rows.
const table = (source) => source.trim().split('\n').map(line => {
  const at = line.indexOf(' ');
  return [line.slice(0, at), line.slice(at + 1)];
});

const STATUS = table(`
100 Continue
101 Switching Protocols
103 Early Hints
200 OK
201 Created
202 Accepted
204 No Content
206 Partial Content
301 Moved Permanently
302 Found
303 See Other
304 Not Modified
307 Temporary Redirect
308 Permanent Redirect
400 Bad Request
401 Unauthorized: sign-in needed
402 Payment Required
403 Forbidden: access not allowed
404 Not Found
405 Method Not Allowed
406 Not Acceptable
408 Request Timeout
409 Conflict
410 Gone
411 Length Required
412 Precondition Failed
413 Content Too Large
414 URI Too Long
415 Unsupported Media Type
416 Range Not Satisfiable
418 I'm a teapot
422 Unprocessable Content
425 Too Early
426 Upgrade Required
428 Precondition Required
429 Too Many Requests
431 Request Header Fields Too Large
451 Unavailable For Legal Reasons
500 Internal Server Error
501 Not Implemented
502 Bad Gateway: invalid reply from upstream
503 Service Unavailable
504 Gateway Timeout: no reply from upstream
505 HTTP Version Not Supported
507 Insufficient Storage
511 Network Authentication Required`);

const MIME = table(`
.html text/html
.css text/css
.js text/javascript
.json application/json
.xml application/xml
.txt text/plain
.csv text/csv
.md text/markdown
.pdf application/pdf
.zip application/zip
.gz application/gzip
.png image/png
.jpg image/jpeg
.jpeg image/jpeg
.gif image/gif
.webp image/webp
.avif image/avif
.svg image/svg+xml
.ico image/vnd.microsoft.icon
.mp3 audio/mpeg
.wav audio/wav
.mp4 video/mp4
.webm video/webm
.woff font/woff
.woff2 font/woff2
.ttf font/ttf
.otf font/otf
.wasm application/wasm
.doc application/msword
.docx application/vnd.openxmlformats-officedocument.wordprocessingml.document
.xls application/vnd.ms-excel
.xlsx application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
.pptx application/vnd.openxmlformats-officedocument.presentationml.presentation
Binary application/octet-stream
Form application/x-www-form-urlencoded
Upload multipart/form-data`);

const PORTS = table(`
20 FTP data
21 FTP control
22 SSH, SFTP
23 Telnet
25 SMTP
53 DNS
67 DHCP server
68 DHCP client
80 HTTP
110 POP3
123 NTP
143 IMAP
389 LDAP
443 HTTPS
465 SMTP over TLS
587 SMTP submission
636 LDAPS
993 IMAP over TLS
995 POP3 over TLS
1433 SQL Server
1521 Oracle Database
2049 NFS
2181 ZooKeeper
2375 Docker API without TLS
2376 Docker API with TLS
2379 etcd
3000 Node.js, Next.js and Grafana default
3306 MySQL, MariaDB
3389 Remote Desktop
5000 Flask default
5173 Vite default
5432 PostgreSQL
5672 RabbitMQ
5900 VNC
6379 Redis
6443 Kubernetes API
8000 Django default
8080 HTTP alternative, Tomcat
8443 HTTPS alternative
9000 SonarQube, PHP-FPM
9090 Prometheus
9092 Kafka
9200 Elasticsearch
11211 Memcached
15672 RabbitMQ management
27017 MongoDB`);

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

function shellWords(source) {
  const s = source.replace(/\\\r?\n/g, ' ');
  const words = [];
  let word = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "'" || c === '"') {
      word ??= '';
      for (i++; s[i] !== c; i++) {
        if (i >= s.length) throw new Error('A quote is never closed.');
        if (c === '"' && s[i] === '\\' && /["\\$`]/.test(s[i + 1])) i++;
        word += s[i];
      }
    } else if (/\s/.test(c)) {
      if (word !== null) words.push(word);
      word = null;
    } else {
      word = (word ?? '') + (c === '\\' ? s[++i] ?? '' : c);
    }
  }
  if (word !== null) words.push(word);
  return words;
}

const CURL_DATA = ['-d', '--data', '--data-raw', '--data-ascii', '--data-binary'];
const CURL_UNSUPPORTED = ['-F', '--form', '-G', '--get', '-T', '--upload-file', '--data-urlencode'];
const CURL_IGNORED_WITH_VALUE = ['-o', '--output', '-A', '--user-agent', '-b', '--cookie', '-m', '--max-time', '--connect-timeout', '-e', '--referer', '-x', '--proxy', '-w', '--write-out'];

function curlToFetch(source) {
  const [command, ...words] = shellWords(source.trim());
  if (command !== 'curl') throw new Error('The command must start with curl.');
  // Split "-XPOST" and "--request=POST" into flag and value.
  const args = words.flatMap(word => {
    if (/^-[XHdu]./.test(word)) return [word.slice(0, 2), word.slice(2)];
    if (/^--[\w-]+=/.test(word)) return [word.slice(0, word.indexOf('=')), word.slice(word.indexOf('=') + 1)];
    return [word];
  });

  const headers = {};
  const data = [];
  const ignored = [];
  let method;
  let url;
  while (args.length) {
    const arg = args.shift();
    const value = () => {
      if (!args.length) throw new Error(`${arg} needs a value.`);
      return args.shift();
    };
    if (arg === '-X' || arg === '--request') method = value().toUpperCase();
    else if (arg === '-H' || arg === '--header') {
      const [, name, content] = value().match(/^([^:]+):\s*([\s\S]*)$/) || [];
      if (name) headers[name.trim()] = content.trim();
    } else if (CURL_DATA.includes(arg)) {
      const body = value();
      if (body.startsWith('@') && arg !== '--data-raw') throw new Error('Reading data from a file (@) is not supported here.');
      data.push(body);
    } else if (arg === '--json') {
      data.push(value());
      headers['Content-Type'] ??= 'application/json';
      headers.Accept ??= 'application/json';
    } else if (arg === '-u' || arg === '--user') headers.Authorization = `Basic ${bytesToBase64(toBytes(value()))}`;
    else if (arg === '--url') url = value();
    else if (CURL_UNSUPPORTED.includes(arg)) throw new Error(`${arg} is not supported here.`);
    else if (CURL_IGNORED_WITH_VALUE.includes(arg)) ignored.push(`${arg} ${value()}`);
    else if (arg.startsWith('-')) ignored.push(arg);
    else url ??= arg;
  }
  if (!url) throw new Error('No URL found.');
  if (data.length && !Object.keys(headers).some(h => h.toLowerCase() === 'content-type')) {
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
  }

  const options = {
    method: method || (data.length ? 'POST' : 'GET'),
    ...(Object.keys(headers).length && { headers }),
    ...(data.length && { body: data.join('&') }),
  };
  const target = JSON.stringify(/^https?:\/\//.test(url) ? url : `http://${url}`);
  return [
    ...(ignored.length ? [`// Not converted: ${ignored.join(' ').replace(/\s+/g, ' ')}`] : []),
    `const response = await fetch(${target}, ${JSON.stringify(options, null, 2)});`,
    'const body = await response.text();',
  ].join('\n');
}

const ipText = (n) => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join('.');

function subnet(cidr) {
  const parts = cidr.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/)?.slice(1).map(Number);
  if (!parts || parts.slice(0, 4).some(p => p > 255) || parts[4] > 32) throw new Error('Use the form 192.168.1.0/24.');
  const prefix = parts[4];
  const ip = parts.slice(0, 4).reduce((n, p) => n * 256 + p, 0);
  const size = 2 ** (32 - prefix);
  const first = Math.floor(ip / size) * size;
  const last = first + size - 1;
  // /31 and /32 have no separate network and broadcast addresses.
  const edge = prefix >= 31 ? 0 : 1;
  return {
    rows: [
      ['Network', `${ipText(first)}/${prefix}`],
      ['Subnet mask', ipText(2 ** 32 - size)],
      ['First host', ipText(first + edge)],
      ['Last host', ipText(last - edge)],
      ['Broadcast', edge ? ipText(last) : 'None'],
      ['Usable hosts', (size - 2 * edge).toLocaleString('en-US')],
      ['Total addresses', size.toLocaleString('en-US')],
    ],
  };
}

export default [
  {
    id: 'url-parser', name: 'URL parser', desc: 'Split a URL into its parts and parameters',
    inputs: [area('source', 'URL', 'https://example.com:8080/search?q=next+js&page=2#results', 3)],
    run: ({ source }) => {
      if (!URL.canParse(source.trim())) throw new Error('Enter a full URL, including https://.');
      const url = new URL(source.trim());
      const rows = [['Protocol', url.protocol], ['Host', url.hostname], ['Port', url.port], ['Path', url.pathname], ['Hash', url.hash]];
      return { rows: [...rows.filter(r => r[1]), ...[...url.searchParams].map(([k, v]) => [`Parameter: ${k}`, v])] };
    },
  },
  {
    id: 'curl-to-fetch', name: 'cURL to fetch', desc: 'Turn a curl command into JavaScript',
    inputs: [area('source', 'curl command', `curl -X POST https://api.example.com/users \\\n  -H 'Content-Type: application/json' \\\n  -d '{"name":"Asha"}'`)],
    run: ({ source }) => curlToFetch(source),
  },
  {
    id: 'http-status', name: 'HTTP status codes', desc: 'Look up what a status code means',
    inputs: [text('query', 'Search', '', 'e.g. 404 or gateway')],
    run: ({ query }) => search(STATUS, query),
  },
  {
    id: 'mime-types', name: 'MIME types', desc: 'Find the content type for a file',
    inputs: [text('query', 'Search', '', 'e.g. svg or image')],
    run: ({ query }) => search(MIME, query),
  },
  {
    id: 'port-lookup', name: 'Port numbers', desc: 'Which service usually uses a port',
    inputs: [text('query', 'Search', '', 'e.g. 5432 or redis')],
    run: ({ query }) => search(PORTS, query),
  },
  {
    id: 'subnet-calculator', name: 'Subnet calculator', desc: 'IPv4 range, mask and hosts from CIDR',
    inputs: [text('cidr', 'CIDR', '192.168.1.0/24')],
    run: ({ cidr }) => subnet(cidr),
  },
  {
    id: 'color-converter', name: 'Color converter', desc: 'Convert between HEX, RGB and HSL',
    inputs: [text('source', 'Color', '#1f4b7a')],
    run: ({ source }) => {
      const rgb = parseColor(source);
      const color = contrast(rgb, [255, 255, 255]) > contrast(rgb, [0, 0, 0]) ? '#ffffff' : '#000000';
      return { rows: [['HEX', colorHex(rgb)], ['RGB', `rgb(${rgb.join(', ')})`], ['HSL', colorHSL(rgb)]], sample: { color, background: colorHex(rgb) } };
    },
  },
  {
    id: 'contrast-checker', name: 'Contrast checker', desc: 'Check text colors against WCAG',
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
    id: 'px-to-rem', name: 'PX to REM converter', desc: 'Convert CSS sizes both ways',
    inputs: [num('value', 'Size', 24), select('unit', 'Unit', ['px', 'rem']), num('root', 'Root font size in px', 16)],
    run: ({ value, unit, root }) => {
      const size = number(value, 'Size');
      const base = number(root, 'Root font size', { min: 1 });
      return unit === 'px' ? `${round(size / base, 4)}rem` : `${round(size * base, 4)}px`;
    },
  },
  {
    id: 'css-clamp', name: 'CSS clamp generator', desc: 'Font sizes that scale with the screen',
    inputs: [num('minSize', 'Smallest size, px', 16), num('maxSize', 'Largest size, px', 32), num('minWidth', 'From screen width, px', 375), num('maxWidth', 'To screen width, px', 1280)],
    run: (values) => {
      const [minSize, maxSize, minWidth, maxWidth] = ['minSize', 'maxSize', 'minWidth', 'maxWidth'].map(k => number(values[k], 'Every value', { min: 1 }));
      if (maxWidth <= minWidth) throw new Error('The second screen width must be larger than the first.');
      if (maxSize < minSize) throw new Error('The largest size must not be below the smallest.');
      const slope = (maxSize - minSize) / (maxWidth - minWidth);
      const rem = (px) => `${round(px / 16, 4)}rem`;
      return `font-size: clamp(${rem(minSize)}, ${rem(minSize - slope * minWidth)} + ${round(slope * 100, 4)}vw, ${rem(maxSize)});`;
    },
  },
  {
    id: 'qr-code', name: 'QR code generator', desc: 'Make a QR code for a link or text',
    inputs: [area('source', 'Link or text', 'https://example.com', 3)],
    run: async ({ source }) => {
      if (!source.trim()) throw new Error('Enter a link or some text.');
      const { default: QRCode } = await import('qrcode');
      return { rows: [], image: await QRCode.toDataURL(source.trim(), { width: 480, margin: 2 }) };
    },
  },
];
