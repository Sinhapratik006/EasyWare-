import { assertSameSite, errorResponse, fetchPhoto } from '../../../../services/mediaStore';

// GET ?src=<picture address from /api/media>
export async function GET(request) {
  try {
    assertSameSite(request);
    const { body, type } = await fetchPhoto(new URL(request.url).searchParams.get('src'), request.signal);
    return new Response(body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) {
    return errorResponse(error);
  }
}
