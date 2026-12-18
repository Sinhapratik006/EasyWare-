// Claude models the site may use. Prices are US dollars per million tokens, as of November 2026.
// Check https://claude.com/pricing before you rely on them.
export const AI_MODELS = [
  { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', input: 4, output: 20, good: 'hard reasoning, code and careful writing' },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', input: 2, output: 10, good: 'everyday writing, coding and analysis' },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', input: 0.1, output: 0.5, good: 'simple, fast, high-volume work' },
];

export const DEFAULT_MODEL = 'claude-opus-5-5';

// Haiku costs more for prompts over 100,000 tokens.
export function requestCost(model, inputTokens, outputTokens) {
  const long = model.id === 'claude-haiku-5-5' && inputTokens > 100_000 ? 5 : 1;
  return ((inputTokens * model.input + outputTokens * model.output) * long) / 1e6;
}
