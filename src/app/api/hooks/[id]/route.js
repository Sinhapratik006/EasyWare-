import { MAX_BODY, addRequest, isInboxId } from '../../../../services/webhookStore';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Headers': '*' };

// Reads at most MAX_BODY bytes, whatever size the sender claims.
async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    chunks.push(chunk);
    size += chunk.length;
    if (size >= MAX_BODY) break;
  }
  return { body: Buffer.concat(chunks).subarray(0, MAX_BODY).toString('utf8'), cut: size > MAX_BODY };
}

async function record(request, { params }) {
  const { id } = await params;
  if (!isInboxId(id)) return Response.json({ error: 'Unknown webhook address' }, { status: 404, headers: CORS });
  const headers = [...request.headers].filter(([name]) => name !== 'cookie');
  addRequest(id, {
    id: crypto.randomUUID(), at: Date.now(), method: request.method, query: new URL(request.url).search.slice(0, 2000), headers, ...await readBody(request),
  });
  return Response.json({ received: true }, { headers: CORS });
}

export { record as GET, record as POST, record as PUT, record as PATCH, record as DELETE };

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
