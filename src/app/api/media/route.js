import { assertSameSite, errorResponse, inspect } from '../../../services/mediaStore';

// GET ?url=<link to a post> lists its photos and videos.
export async function GET(request) {
  try {
    assertSameSite(request);
    return Response.json(await inspect(new URL(request.url).searchParams.get('url'), request.signal));
  } catch (error) {
    return errorResponse(error);
  }
}
