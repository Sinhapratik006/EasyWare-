// Turns a link to one post into { platform, id, url }, or null. The url is rebuilt from the post's id,
// so nothing else from the visitor's text reaches the downloader.
const HOSTS = [
  ['X', /^(x|twitter)\.com$/],
  ['Instagram', /^instagram\.com$/],
  ['Pinterest', /^([a-z]{2}\.)?pinterest\.(com|[a-z]{2}|com?\.[a-z]{2})$/],
];

const POSTS = {
  X: ({ pathname }) => {
    const id = pathname.match(/\/status\/(\d{1,20})(?:\/|$)/)?.[1];
    return id && [id, `https://x.com/i/status/${id}`];
  },
  Instagram: ({ pathname }) => {
    const id = pathname.match(/^\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([\w-]{5,40})(?:\/|$)/)?.[1];
    return id && [id, `https://www.instagram.com/p/${id}/`];
  },
  Pinterest: ({ pathname }) => {
    const id = pathname.match(/^\/pin\/(?:[^/]*--)?(\d{1,25})(?:\/|$)/)?.[1];
    return id && [id, `https://www.pinterest.com/pin/${id}/`];
  },
};

export function parseMediaLink(text) {
  let link;
  try {
    const trimmed = text.trim();
    link = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  const host = link.hostname.replace(/^(www|m|mobile)\./, '');
  const platform = HOSTS.find(([, pattern]) => pattern.test(host))?.[0];
  const post = platform && POSTS[platform](link);
  return post ? { platform, id: post[0], url: post[1] } : null;
}
