import { clearRequests, isInboxId, readRequests } from '../../../../../services/webhookStore';

// The webhook inspector reads its inbox here. Other sites cannot, because no CORS headers are sent.
export async function GET(request, { params }) {
  const { id } = await params;
  if (!isInboxId(id)) return Response.json({ error: 'Unknown webhook address' }, { status: 404 });
  return Response.json(readRequests(id), { headers: { 'Cache-Control': 'no-store' } });
}

export async function DELETE(request, { params }) {
  clearRequests((await params).id);
  return new Response(null, { status: 204 });
}
