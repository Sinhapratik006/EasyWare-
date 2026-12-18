import { num, number, round, select, text } from './helpers.js';

const ZONES = [
  'UTC', 'Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland',
  'Europe/London', 'Europe/Berlin', 'Europe/Moscow', 'Africa/Johannesburg', 'America/Sao_Paulo',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
];
const zoneOptions = ZONES.map(z => [z, z.replace(/^.*\//, '').replace(/_/g, ' ')]);
const DAY = 86400000;
const SIZE_UNITS = { B: 1, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 };
const BASE_PREFIX = { 2: /^0b/, 8: /^0o/, 16: /^0x/ };

// Wall-clock time in a zone, expressed as if it were UTC milliseconds.
function wallClock(time, timeZone) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  });
  const p = Object.fromEntries(format.formatToParts(new Date(time)).map(part => [part.type, Number(part.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

function zonedToUTC(local, timeZone) {
  const target = Date.parse(`${local}Z`);
  let time = target;
  // The second pass corrects times near a daylight saving change.
  for (let i = 0; i < 2; i++) time += target - wallClock(time, timeZone);
  return time;
}

function formatDuration(seconds) {
  let rest = Math.round(seconds);
  if (seconds > 0 && rest === 0) return 'under 1s';
  const parts = [];
  for (const [unit, size] of [['d', 86400], ['h', 3600], ['m', 60], ['s', 1]]) {
    if (rest >= size) {
      parts.push(`${Math.floor(rest / size)}${unit}`);
      rest %= size;
    }
  }
  return parts.join(' ') || '0s';
}

function parseInteger(source, base) {
  const digits = source.trim().toLowerCase().replace(/[\s_]/g, '').replace(BASE_PREFIX[base] ?? /^$/, '');
  if (!digits || ![...digits].every(c => parseInt(c, 36) < base)) throw new Error(`"${source}" is not a valid base ${base} number.`);
  return [...digits].reduce((sum, c) => sum * BigInt(base) + BigInt(parseInt(c, 36)), 0n);
}

function parseDate(value, label) {
  const time = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(time)) throw new Error(`Choose ${label} date.`);
  return time;
}

export default [
  {
    id: 'timestamp-converter', name: 'Unix timestamp converter', desc: 'Convert between timestamps and dates',
    inputs: [text('source', 'Timestamp or date (empty for now)', '', 'e.g. 1700000000 or 2026-01-31')],
    run: ({ source }) => {
      const s = source.trim();
      const n = Number(s);
      // Numbers this large are milliseconds; smaller ones are seconds.
      const time = !s ? Date.now() : Number.isNaN(n) ? Date.parse(s) : Math.abs(n) < 1e11 ? n * 1000 : n;
      const d = new Date(time);
      if (Number.isNaN(d.getTime())) throw new Error('This is not a timestamp or date.');
      return {
        rows: [
          ['Seconds', String(Math.floor(time / 1000))], ['Milliseconds', String(time)],
          ['ISO 8601', d.toISOString()], ['UTC', d.toUTCString()], ['Your time', d.toLocaleString()],
        ],
      };
    },
  },
  {
    id: 'timezone-converter', name: 'Time zone converter', desc: 'See a time across major time zones',
    inputs: [{ key: 'time', label: 'Date and time (empty for now)', type: 'datetime-local', value: '' }, select('from', 'In time zone', zoneOptions, 'Asia/Kolkata')],
    run: ({ time, from }) => {
      const at = new Date(time ? zonedToUTC(time, from) : Date.now());
      return {
        rows: zoneOptions.map(([timeZone, label]) => [label, at.toLocaleString('en-GB', {
          timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'shortOffset',
        })]),
      };
    },
  },
  {
    id: 'date-difference', name: 'Date difference', desc: 'Days, weeks and weekdays between dates',
    inputs: [{ key: 'start', label: 'Start', type: 'date', value: '2026-01-01' }, { key: 'end', label: 'End', type: 'date', value: '2026-03-31' }],
    run: ({ start, end }) => {
      const [a, b] = [parseDate(start, 'a start'), parseDate(end, 'an end')].sort((x, y) => x - y);
      const days = Math.round((b - a) / DAY);
      if (days > 400000) throw new Error('These dates are too far apart.');
      let weekdays = 0;
      for (let t = a; t <= b; t += DAY) if (![0, 6].includes(new Date(t).getUTCDay())) weekdays++;
      return { rows: [['Days', String(days)], ['Weeks and days', `${Math.floor(days / 7)}w ${days % 7}d`], ['Weekdays, counting both dates', String(weekdays)]] };
    },
  },
  {
    id: 'cron-explainer', name: 'Cron expression explainer', desc: 'Read a schedule and see its next runs',
    inputs: [text('expression', 'Cron expression', '*/15 9-17 * * 1-5')],
    run: async ({ expression }) => {
      const [{ default: cronstrue }, { CronExpressionParser }] = await Promise.all([import('cronstrue'), import('cron-parser')]);
      try {
        const meaning = cronstrue.toString(expression.trim());
        const schedule = CronExpressionParser.parse(expression.trim());
        const next = Array.from({ length: 5 }, () => schedule.next().toDate().toLocaleString());
        return { rows: [['Meaning', meaning], ['Next runs, your time', next.join('\n')]] };
      } catch (e) {
        throw new Error(String(e.message || e).replace(/^Error: /, ''), { cause: e });
      }
    },
  },
  {
    id: 'duration-converter', name: 'Duration converter', desc: 'Turn seconds or "1h 30m" into every unit',
    inputs: [text('source', 'Duration', '1h 30m', '5400, 90m or 1h 30m')],
    run: ({ source }) => {
      const units = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400, w: 604800 };
      const s = source.trim().toLowerCase();
      let seconds;
      if (/^\d+(\.\d+)?$/.test(s)) seconds = Number(s);
      else if (/^(\d+(\.\d+)?\s*(ms|[smhdw])\s*)+$/.test(s)) {
        seconds = [...s.matchAll(/([\d.]+)\s*(ms|[smhdw])/g)].reduce((sum, [, n, unit]) => sum + n * units[unit], 0);
      } else throw new Error('Use seconds, or units such as 1h 30m. Units: ms, s, m, h, d, w.');
      return {
        rows: [
          ['Readable', formatDuration(seconds)], ['Milliseconds', round(seconds * 1000, 3)], ['Seconds', round(seconds, 3)],
          ['Minutes', round(seconds / 60, 4)], ['Hours', round(seconds / 3600, 4)], ['Days', round(seconds / 86400, 4)],
        ],
      };
    },
  },
  {
    id: 'number-base', name: 'Number base converter', desc: 'Binary, octal, decimal and hexadecimal',
    inputs: [text('source', 'Whole number', '255'), select('base', 'Written in', [['10', 'Decimal'], ['16', 'Hexadecimal'], ['2', 'Binary'], ['8', 'Octal']])],
    run: ({ source, base }) => {
      const n = parseInteger(source, Number(base));
      return { rows: [['Decimal', n.toString()], ['Hexadecimal', `0x${n.toString(16).toUpperCase()}`], ['Binary', `0b${n.toString(2)}`], ['Octal', `0o${n.toString(8)}`]] };
    },
  },
  {
    id: 'data-size', name: 'Data size converter', desc: 'Bytes, KB, MiB, GB and more',
    inputs: [num('amount', 'Amount', 1), select('unit', 'Unit', Object.keys(SIZE_UNITS), 'GB')],
    run: ({ amount, unit }) => {
      const size = number(amount, 'Amount', { min: 0 }) * SIZE_UNITS[unit];
      return { rows: Object.entries(SIZE_UNITS).map(([u, factor]) => [u, (size / factor).toLocaleString('en-US', { maximumFractionDigits: 6 })]) };
    },
  },
  {
    id: 'transfer-time', name: 'Transfer time calculator', desc: 'How long a download or upload takes',
    inputs: [num('size', 'File size', 5), select('unit', 'Size unit', ['MB', 'GB', 'TB'], 'GB'), num('speed', 'Speed in Mbps', 100)],
    run: ({ size, unit, speed }) => {
      const bits = number(size, 'File size', { min: 0 }) * SIZE_UNITS[unit] * 8;
      const mbps = number(speed, 'Speed', { min: 0.001 });
      return { rows: [['At full speed', formatDuration(bits / (mbps * 1e6))], ['At 70% of full speed', formatDuration(bits / (mbps * 0.7e6))], ['Megabytes per second', round(mbps / 8)]] };
    },
  },
  {
    id: 'uptime-calculator', name: 'Uptime calculator', desc: 'Allowed downtime for an SLA',
    inputs: [num('uptime', 'Uptime %', 99.9)],
    run: ({ uptime }) => {
      const down = 1 - number(uptime, 'Uptime', { min: 0, max: 100 }) / 100;
      return { rows: [['Per day', 1], ['Per week', 7], ['Per 30 days', 30], ['Per year', 365]].map(([label, days]) => [label, formatDuration(days * 86400 * down)]) };
    },
  },
];
