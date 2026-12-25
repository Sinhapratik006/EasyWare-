import { getApiKey } from './apiKey.js';

// Sends { prompt | messages, systemPrompt, schema, model } and returns { text, model, inputTokens, outputTokens }.
export async function callAi(request) {
  const apiKey = getApiKey();
  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(apiKey && { 'x-api-key': apiKey }) },
    body: JSON.stringify(request),
  });

  const data = await response.json().catch(() => ({ error: `The server answered with status ${response.status}` }));

  if (!response.ok) {
    throw new Error(data.error || 'AI request failed');
  }

  return data;
}

export async function callClaude(prompt, systemPrompt = '', schema = undefined) {
  return (await callAi({ prompt, systemPrompt, schema })).text;
}
