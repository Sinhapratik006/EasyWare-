import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { assertSameSite, errorResponse, fetchVideo } from '../../../../services/mediaStore';

const wholeNumber = (text, max) => (/^\d{1,5}$/.test(text ?? '') ? Math.min(Number(text), max) : 0);

// GET ?url=<link to a post>&item=<number from /api/media>&size=<1080, or nothing for the best>
export async function GET(request) {
  try {
    assertSameSite(request);
    const query = new URL(request.url).searchParams;
    const video = await fetchVideo({
      url: query.get('url'), item: wholeNumber(query.get('item'), 50) || 1, size: wholeNumber(query.get('size'), 10_000),
    }, request.signal);
    const stream = createReadStream(video.file);
    stream.on('close', video.remove);
    return new Response(Readable.toWeb(stream), {
      headers: { 'Content-Type': video.ext === 'mkv' ? 'video/x-matroska' : `video/${video.ext}`, 'Content-Length': String(video.bytes) },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
