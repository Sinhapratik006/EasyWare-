// Answers with the JSON, status and delay stored in the address itself. See tools/api.js for how it is made.

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Headers': '*' };
// Only ever JSON, so nobody can use a mock to show a page on this site.
const HEADERS = { ...CORS, 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Cache-Control': 'no-store' };
const NO_BODY = [204, 205, 304];

async function answer(request, { params }) {
  let mock;
  try {
    mock = JSON.parse(Buffer.from((await params).data, 'base64url').toString('utf8'));
  } catch {
    mock = null;
  }
  const status = Number(mock?.s);
  if (!mock || !Number.isInteger(status) || status < 200 || status > 599) {
    return new Response('{"error":"This mock address is not valid"}', { status: 400, headers: HEADERS });
  }
  const delay = Math.min(5000, Math.max(0, Number(mock.d) || 0));
  if (delay) await new Promise(resolve => setTimeout(resolve, delay));
  return new Response(NO_BODY.includes(status) ? null : JSON.stringify(mock.b ?? null), { status, headers: HEADERS });
}

export { answer as GET, answer as POST, answer as PUT, answer as PATCH, answer as DELETE };

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });
