import Anthropic from '@anthropic-ai/sdk';
import { AI_MODELS, DEFAULT_MODEL } from '../../../config/models';

const MAX_PROMPT_LENGTH = 300_000;
const MAX_PDF_LENGTH = 6_000_000;
const DEFAULT_SYSTEM = 'You are a professional resume writer. Be concise, impactful, and ATS-friendly.';

const fail = (error, status) => Response.json({ error }, { status });

const isMessage = message =>
  ['user', 'assistant'].includes(message?.role) && typeof message.content === 'string' && message.content !== '';

// Body: { prompt | messages, systemPrompt?, schema?, model?, pdf? }.
// An "x-api-key" header holds the visitor's own Anthropic key, used instead of the site's. Never log or store it.
// With a JSON schema, "text" is JSON that matches it. "pdf" is base64 and goes with the first message.
export async function POST(request) {
  const ownKey = request.headers.get('x-api-key');
  if (!ownKey && !process.env.ANTHROPIC_API_KEY) return fail('Missing ANTHROPIC_API_KEY', 500);

  let body;
  try {
    body = await request.json();
  } catch {
    return fail('Request body must be JSON', 400);
  }

  const { prompt, systemPrompt, schema, pdf, model = DEFAULT_MODEL } = body ?? {};
  const messages = body?.messages ?? [{ role: 'user', content: prompt }];
  if (!Array.isArray(messages) || !messages.length || !messages.every(isMessage) || messages[0].role !== 'user') {
    return fail('Prompt is required', 400);
  }
  if (!AI_MODELS.some(({ id }) => id === model)) return fail('Unknown model', 400);
  if (messages.reduce((total, { content }) => total + content.length, 0) > MAX_PROMPT_LENGTH) {
    return fail('That text is too long. Try a shorter part of it.', 413);
  }
  if (pdf !== undefined && (typeof pdf !== 'string' || pdf.length > MAX_PDF_LENGTH)) return fail('That PDF is too large', 413);

  const input = messages.map(({ role, content }, i) => ({
    role,
    content: pdf && i === 0
      ? [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf } }, { type: 'text', text: content }]
      : content,
  }));

  try {
    const message = await new Anthropic(ownKey ? { apiKey: ownKey } : {}).beta.messages.create({
      model,
      max_tokens: 16000,
      system: systemPrompt || DEFAULT_SYSTEM,
      messages: input,
      output_config: {
        effort: 'low',
        ...(schema && { format: { type: 'json_schema', schema } }),
      },
      // If the model declines a request, the API retries it on another model. Haiku does not support this.
      ...(!model.includes('haiku') && { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }),
    });

    if (message.stop_reason === 'refusal') return fail('The AI declined this request.', 422);
    if (message.stop_reason === 'max_tokens') return fail('The answer was too long. Try a shorter input.', 502);

    const text = message.content.filter(block => block.type === 'text').map(block => block.text).join('');
    const { input_tokens: inputTokens, output_tokens: outputTokens } = message.usage;
    return Response.json({ text, model: message.model, inputTokens, outputTokens });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return ownKey
        ? fail('Anthropic rejected your API key. Check it, or remove it.', 401)
        : fail('The Anthropic API key was rejected', 500);
    }
    if (error instanceof Anthropic.RateLimitError) return fail('The AI is busy. Try again in a minute.', 429);
    if (error instanceof Anthropic.APIError) return fail(error.error?.error?.message ?? error.message, error.status || 502);
    return fail('AI request failed', 500);
  }
}
