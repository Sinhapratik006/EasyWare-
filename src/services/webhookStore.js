// Recorded webhooks, kept in the server's memory. They are lost on a restart, and a host that runs
// several copies of the site (such as Vercel) needs a shared store like Redis here instead.

const MAX_INBOXES = 300;
const MAX_REQUESTS = 30;
const MAX_AGE = 24 * 60 * 60 * 1000;
export const MAX_BODY = 50_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const isInboxId = id => UUID.test(id);

// On globalThis, so every route file shares one store.
const inboxes = globalThis.easywareWebhooks ??= new Map();

export function addRequest(id, request) {
  const list = inboxes.get(id) ?? [];
  // Inboxes stay ordered by last use, so the first one is the oldest.
  inboxes.delete(id);
  inboxes.set(id, [request, ...list].slice(0, MAX_REQUESTS));
  for (const [key, [latest]] of inboxes) {
    if (inboxes.size <= MAX_INBOXES && Date.now() - latest.at < MAX_AGE) break;
    inboxes.delete(key);
  }
}

export const readRequests = id => (inboxes.get(id) ?? []).filter(request => Date.now() - request.at < MAX_AGE);
export const clearRequests = id => inboxes.delete(id);
