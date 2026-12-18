export const POSTS_KEY = 'creator-posts';

export const STATUSES = ['Idea', 'Draft', 'Scheduled', 'Posted'];

export const PLATFORMS = {
  X: { limit: 280, open: text => `https://x.com/intent/post?text=${encodeURIComponent(text)}` },
  Instagram: { limit: 2200, open: () => 'https://www.instagram.com/' },
  LinkedIn: { limit: 3000, open: text => `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}` },
  YouTube: { limit: 5000, open: () => 'https://studio.youtube.com/' },
};

export const newPost = (fields = {}) => ({
  id: crypto.randomUUID(), title: '', text: '', platform: 'X', status: 'Idea', date: '', ...fields,
});

// X counts every link as 23 characters.
export const postLength = ({ platform, text }) =>
  [...(platform === 'X' ? text.replace(/https?:\/\/\S+/g, '#'.repeat(23)) : text)].length;

export const dayKey = date =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

// Weeks of a month, Monday first, including the days that complete the first and last week.
export function monthDays(year, month) {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const length = new Date(year, month + 1, 0).getDate();
  const cells = Math.ceil((lead + length) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => new Date(year, month, i - lead + 1));
}

const icsText = text => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
const icsDate = date => date.toISOString().replace(/[-:]|\.\d+/g, '');

// Lines may hold at most 75 bytes; longer ones continue on a line that starts with a space.
function foldLine(line) {
  const encoder = new TextEncoder();
  let out = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > 74) {
      out += '\r\n ';
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

export function toCalendarFile(posts, now = new Date()) {
  const events = posts.filter(post => post.date).flatMap(post => {
    const start = new Date(post.date);
    return [
      'BEGIN:VEVENT',
      `UID:${post.id}@easyware`,
      `DTSTAMP:${icsDate(now)}`,
      `DTSTART:${icsDate(start)}`,
      `DTEND:${icsDate(new Date(start.getTime() + 15 * 60000))}`,
      `SUMMARY:${icsText(`Post on ${post.platform}: ${post.title || 'Untitled'}`)}`,
      `DESCRIPTION:${icsText(post.text)}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Time to post', 'TRIGGER:-PT10M', 'END:VALARM',
      'END:VEVENT',
    ];
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Easyware//Content Planner//EN', ...events, 'END:VCALENDAR', '']
    .map(foldLine).join('\r\n');
}
