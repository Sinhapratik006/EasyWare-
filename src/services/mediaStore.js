// Server only. Reads and downloads public posts with yt-dlp (https://github.com/yt-dlp/yt-dlp).
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseMediaLink } from './mediaLink.js';

const YTDLP = process.env.YTDLP_PATH || 'yt-dlp';
const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
const MAX_MB = 500;
const MAX_RUNNING = 3;
const PHOTO_HOSTS = /(^|\.)(twimg\.com|pinimg\.com|cdninstagram\.com|fbcdn\.net)$/;

export class MediaError extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}

export const errorResponse = error => {
  const known = error instanceof MediaError;
  if (!known && error.name !== 'AbortError') console.error(error); // AbortError: the visitor left
  return Response.json({ error: known ? error.message : 'Something went wrong while reading that post.' }, { status: known ? error.status : 500 });
};

// Stops other websites from starting downloads through a visitor's browser.
export function assertSameSite(request) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') throw new MediaError('Open this from the Easyware page.', 403);
}

function run(command, args, { signal, timeout }) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal, timeout });
    const out = [];
    let errors = '';
    child.stdout.on('data', chunk => out.push(chunk));
    child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-4000); });
    child.on('error', reject);
    child.on('close', (code, killedBy) => resolve({ code, killedBy, errors, output: Buffer.concat(out).toString('utf8') }));
  });
}

let ffmpeg;
const hasFfmpeg = () => {
  ffmpeg ??= run(FFMPEG, ['-version'], { timeout: 10_000 }).then(({ code }) => code === 0, () => false);
  return ffmpeg;
};

function explain(errors) {
  if (/not a bot|rate.?limit|too many requests|429/i.test(errors)) return 'The platform is limiting requests from this server. Try again later.';
  if (/log.?in|sign in|cookies|private|protected|age.restricted|members.only|empty media response/i.test(errors)) {
    return 'This post is private, age-restricted or needs a login. Only public posts work.';
  }
  if (/not available|unavailable|removed|deleted|does not exist|404/i.test(errors)) return 'This post is not available. It may be deleted or blocked in this region.';
  return 'Could not read that post. If this keeps happening, the site owner may need to update yt-dlp.';
}

let running = 0;

async function ytdlp(link, args, options) {
  if (running >= MAX_RUNNING) throw new MediaError('Other downloads are running. Try again in a minute.', 429);
  running++;
  try {
    const result = await run(YTDLP, [
      '--ignore-config', '--no-warnings', '--no-progress', '--socket-timeout', '20',
      '--use-extractors', 'twitter,instagram,pinterest',
      ...(await hasFfmpeg() && FFMPEG !== 'ffmpeg' ? ['--ffmpeg-location', FFMPEG] : []),
      ...args, '--', link.url,
    ], options);
    if (result.killedBy) throw new MediaError('That took too long. Try a lower quality or a shorter video.', 504);
    if (result.code !== 0) {
      console.error(`yt-dlp: ${result.errors}`);
      throw new MediaError(explain(result.errors));
    }
    return result.output;
  } catch (error) {
    if (error.code === 'ENOENT') throw new MediaError('Downloads are not set up on this server. It needs yt-dlp; see “Media downloader” in the README.', 501);
    throw error;
  } finally {
    running--;
  }
}

function readLink(text) {
  const link = parseMediaLink(text ?? '');
  if (!link) throw new MediaError('Paste a link to one post, video or pin on X, Instagram or Pinterest.', 400);
  return link;
}

// pin.it links only lead to a pin after a redirect or two.
async function followShortLink(text) {
  let url = URL.parse(/^https?:/i.test(text) ? text : `https://${text}`);
  if (url?.hostname !== 'pin.it') return text;
  for (let i = 0; i < 4 && !parseMediaLink(url.href); i++) {
    if (!/^(pin\.it|([a-z]+\.)?pinterest\.com)$/.test(url.hostname)) break;
    url.protocol = 'https:';
    url.port = '';
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    const next = response.headers.get('location');
    if (!next) break;
    url = new URL(next, url);
  }
  return url.href;
}

// yt-dlp reads only videos on X. FxTwitter is a free public service that also lists the photos.
async function xPhotos(id) {
  const response = await fetch(`https://api.fxtwitter.com/status/${id}`, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`FxTwitter answered with status ${response.status}`);
  return ((await response.json()).tweet?.media?.photos ?? []).map(photo => photo.url);
}

// Returns { platform, title, url, items: [{ type: 'video', item, cover, sizes, silent } | { type: 'photo', cover }] }.
export async function inspect(text, signal) {
  const link = readLink(await followShortLink((text ?? '').trim()));
  const [info, photos] = await Promise.allSettled([
    ytdlp(link, ['--no-playlist', '--ignore-no-formats-error', '--dump-single-json'], { signal, timeout: 90_000 }),
    link.platform === 'X' ? xPhotos(link.id) : [],
  ]);
  const extra = photos.status === 'fulfilled' ? photos.value : [];
  if (info.status === 'rejected' && !extra.length) throw info.reason;

  const post = info.status === 'fulfilled' ? JSON.parse(info.value) : {};
  if (post.is_live) throw new MediaError('Live streams cannot be downloaded. Try again after it ends.');
  const merges = await hasFfmpeg();
  const items = (post.entries ?? [post]).map((entry, i) => {
    const cover = entry?.thumbnails?.at(-1)?.url ?? entry?.thumbnail;
    const videos = (entry?.formats ?? []).filter(format => format.vcodec !== 'none' && format.ext !== 'mhtml');
    if (!videos.length) return cover ? { type: 'photo', cover } : null;
    // Without ffmpeg, picture and sound that come as separate files cannot be joined.
    const whole = videos.filter(format => format.acodec !== 'none');
    const usable = merges || !whole.length ? videos : whole;
    const sizes = [...new Set(usable.map(({ width, height }) => Math.min(width || height, height)).filter(Boolean))].sort((a, b) => b - a);
    return { type: 'video', item: i + 1, cover, sizes, silent: !merges && !whole.length };
  });
  const found = [...items.filter(Boolean), ...extra.map(cover => ({ type: 'photo', cover }))];
  if (!found.length) {
    if (photos.status === 'rejected') throw new MediaError('Could not read the photos of that post. Try again later.', 502);
    throw new MediaError('There is no photo or video in that post.', 404);
  }
  return { platform: link.platform, title: !post.title || /^\w+ video #\w+$/.test(post.title) ? `${link.platform} post` : post.title, url: link.url, items: found };
}

// Downloads one video to a temporary folder. The caller must call remove().
export async function fetchVideo({ url, item, size }, signal) {
  const link = readLink(url);
  const folder = await mkdtemp(path.join(tmpdir(), 'easyware-'));
  const remove = () => rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(console.error);
  try {
    const merges = await hasFfmpeg();
    await ytdlp(link, [
      '--no-playlist', '--playlist-items', String(item), '--max-filesize', `${MAX_MB}M`, '--match-filters', '!is_live',
      '--format', merges ? 'bv*+ba/b/bv*' : 'b/bv*', '--format-sort', `res${size ? `:${size}` : ''},vcodec:h264,acodec:aac`,
      '--merge-output-format', 'mp4', '--output', path.join(folder, 'video.%(ext)s'),
    ], { signal, timeout: 10 * 60_000 });
    const name = (await readdir(folder)).find(file => /^video\.(mp4|webm|mkv|mov)$/.test(file));
    const bytes = name ? (await stat(path.join(folder, name))).size : 0;
    if (!bytes || bytes > MAX_MB * 1024 * 1024) throw new MediaError(`This video is larger than ${MAX_MB} MB. Choose a lower quality.`, 413);
    return { file: path.join(folder, name), bytes, ext: path.extname(name).slice(1), remove };
  } catch (error) {
    await remove();
    throw error;
  }
}

// Passes a picture through, because the platforms block showing or saving it from another site.
export async function fetchPhoto(src, signal) {
  const url = URL.parse(src ?? '');
  if (url?.protocol !== 'https:' || url.port || !PHOTO_HOSTS.test(url.hostname)) throw new MediaError('Unknown picture address', 400);
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !/^image\/(jpeg|png|webp|gif|avif|heic)/.test(type)) {
    await response.body?.cancel();
    throw new MediaError('The picture could not be loaded. Find the post again for a fresh link.', 502);
  }
  return { body: response.body, type };
}
