import { hookTypes } from './hooks.js';

// "1:02:03.5", "02:03,500" or "45" to seconds. NaN when it is not a time.
export function parseTime(text) {
  const clean = String(text).trim().replace(',', '.');
  if (!/^(\d+:){0,2}\d+(\.\d+)?$/.test(clean)) return NaN;
  return clean.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export function formatTime(seconds) {
  const whole = Math.floor(seconds);
  const h = Math.floor(whole / 3600);
  const m = Math.floor(whole / 60) % 60;
  const s = String(whole % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

const CUE_TIMES = /^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)/;
const LINE_TIME = /^\s*[[(]?((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d+)?)[\])]?\s*[-–:]?\s*(.*)$/;

function parseSubtitleFile(lines) {
  const cues = [];
  let previousLine = '';
  for (let i = 0; i < lines.length; i++) {
    const times = lines[i].match(CUE_TIMES);
    if (!times) continue;
    const words = [];
    while (i + 1 < lines.length && lines[i + 1].trim() && !CUE_TIMES.test(lines[i + 1])) {
      const line = lines[++i].replace(/<[^>]*>/g, '').trim();
      // YouTube's automatic captions repeat the previous line in each cue.
      if (line && line !== previousLine) words.push(line);
      if (line) previousLine = line;
    }
    const start = parseTime(times[1]);
    const end = parseTime(times[2]);
    if (words.length && end > start) cues.push({ start, end, text: words.join(' ') });
  }
  return cues;
}

function parseTimestampedLines(lines) {
  const cues = [];
  for (const line of lines) {
    const match = line.match(LINE_TIME);
    if (match) cues.push({ start: parseTime(match[1]), text: match[2].trim() });
    else if (cues.length && line.trim()) cues.at(-1).text = `${cues.at(-1).text} ${line.trim()}`.trim();
  }
  return cues
    .filter(cue => cue.text)
    .map((cue, i, all) => {
      const spoken = Math.max(2, cue.text.split(/\s+/).length / 2.5);
      const next = all[i + 1]?.start;
      return { ...cue, end: next > cue.start ? next : cue.start + spoken };
    });
}

// Accepts SRT, VTT, or text with a time before each line, such as a copied YouTube transcript.
export function parseTranscript(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  return lines.some(line => CUE_TIMES.test(line)) ? parseSubtitleFile(lines) : parseTimestampedLines(lines);
}

const STRONG = /\b(secret|mistakes?|never|nobody|everyone|truth|wrong|crazy|insane|shocking|money|million|billion|fail(?:ed|ure)?|quit|fired|love|hate|afraid|scared|best|worst|biggest|changed my life|regret|lie|lied|free|actually|honestly)\b/gi;

function firstSentence(text) {
  const sentence = text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;
  return sentence.length > 90 ? `${sentence.slice(0, 88).replace(/\s+\S*$/, '')}…` : sentence;
}

function scoreMoment(text, seconds, endsCleanly) {
  const opening = firstSentence(text);
  const hooks = hookTypes(opening);
  const strong = new Set((text.match(STRONG) ?? []).map(word => word.toLowerCase()));
  const pace = text.split(/\s+/).length / seconds;

  const reasons = [];
  if (hooks.length) reasons.push(`opens with: ${hooks.join(', ').toLowerCase()}`);
  if (strong.size) reasons.push(`strong words: ${[...strong].slice(0, 4).join(', ')}`);
  if (pace > 2.6) reasons.push('fast talking');
  if (endsCleanly) reasons.push('ends on a full sentence');

  const score = hooks.length * 3 + Math.min(strong.size, 5) * 1.5 + Math.min(pace, 4) + (endsCleanly ? 2 : 0);
  return { score, reasons, hook: opening };
}

const endsSentence = text => /[.!?]["')\]]*$/.test(text.trim());

// Scores every possible start, then keeps the best moments that do not overlap.
export function findMoments(cues, { min = 20, max = 60, count = 5 } = {}) {
  const candidates = [];
  for (let i = 0; i < cues.length; i++) {
    let best = null;
    for (let j = i; j < cues.length; j++) {
      const seconds = cues[j].end - cues[i].start;
      if (seconds > max) break;
      if (seconds < min) continue;
      const clean = endsSentence(cues[j].text);
      if (!best || (clean && !best.clean)) best = { j, clean };
      if (clean) break;
    }
    if (!best) continue;
    const text = cues.slice(i, best.j + 1).map(cue => cue.text).join(' ');
    const start = cues[i].start;
    const end = cues[best.j].end;
    const startsCleanly = i === 0 || endsSentence(cues[i - 1].text);
    const { score, reasons, hook } = scoreMoment(text, end - start, best.clean);
    candidates.push({ start, end, title: hook, hook, reason: reasons.join('; '), score: score + (startsCleanly ? 2 : 0) });
  }

  const picked = [];
  for (const moment of candidates.sort((a, b) => b.score - a.score)) {
    if (picked.length === count) break;
    if (picked.every(other => moment.end <= other.start || moment.start >= other.end)) picked.push(moment);
  }
  return picked;
}

// Cuts a clip's cues into short captions, timed from the start of the clip.
export function clipCaptions(cues, start, end, wordsPerCaption = 5) {
  return cues
    .filter(cue => cue.end > start && cue.start < end)
    .flatMap(cue => {
      const words = cue.text.split(/\s+/);
      const groups = Math.ceil(words.length / wordsPerCaption);
      const each = (cue.end - cue.start) / groups;
      return Array.from({ length: groups }, (_, i) => ({
        start: Math.max(0, cue.start + i * each - start),
        end: Math.min(end, cue.start + (i + 1) * each) - start,
        text: words.slice(i * wordsPerCaption, (i + 1) * wordsPerCaption).join(' '),
      }));
    })
    .filter(caption => caption.end > caption.start);
}

function srtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const part = (value, size = 2) => String(value).padStart(size, '0');
  return `${part(Math.floor(ms / 3600000))}:${part(Math.floor(ms / 60000) % 60)}:${part(Math.floor(ms / 1000) % 60)},${part(ms % 1000, 3)}`;
}

export const toSrt = captions => captions
  .map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`)
  .join('\n');

export function youtubeId(url) {
  return url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/))([\w-]{11})/)?.[1] ?? null;
}
