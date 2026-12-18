import { callAi } from '../services/aiService.js';
import { AI_MODELS, requestCost } from '../config/models.js';
import { area, ask, num, number, round, select, text } from './helpers.js';

const modelOptions = AI_MODELS.map(m => [m.id, m.name]);
const dollars = value => `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: value < 0.01 ? 6 : 2 })}`;
// English text averages three to four characters per token.
const estimateTokens = source => Math.ceil(source.length / 3.5);

const words = source => source.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];

function similarity(a, b) {
  const [x, y] = [new Set(words(a)), new Set(words(b))];
  const shared = [...x].filter(word => y.has(word)).length;
  return Math.round((shared / (new Set([...x, ...y]).size || 1)) * 100);
}

const PROMPT_CHECKS = [
  ['Says who the answer is for', /\b(for|audience|reader|user|customer|beginner|developer)s?\b/i, 'Say who will read the answer.'],
  ['Asks for a format', /\b(json|table|list|bullets?|markdown|paragraphs?|format|csv|email|headings?)\b/i, 'Say what shape the answer should have.'],
  ['Sets a length', /\b(\d+|one|two|three|short|brief|under|at most|words?|sentences?)\b/i, 'Give a length, such as "under 100 words".'],
  ['Gives an example', /\b(example|e\.g\.|for instance|like this)\b/i, 'Add one example of a good answer.'],
  ['Explains why', /\b(because|so that|in order to|goal|purpose|want to)\b/i, 'Say what the answer will be used for.'],
];

const TASKS = {
  simple: ['Sort, tag or extract short text', 0], rewrite: ['Summarize, translate or rewrite', 1], chat: ['Chat or customer support', 1],
  code: ['Write or fix code', 2], reason: ['Hard analysis or planning', 2],
};
const BY_POWER = [...AI_MODELS].reverse();

export default [
  {
    id: 'prompt-optimizer', name: 'Prompt optimizer', desc: 'Check a prompt and rewrite it more clearly', sends: 'the prompt', askLabel: 'Improve with AI',
    inputs: [area('prompt', 'Your prompt', 'Write a product description for a water bottle.', 10), text('goal', 'What goes wrong now? (optional)', '', 'e.g. answers are too long')],
    run: ({ prompt }) => {
      if (!prompt.trim()) throw new Error('Enter a prompt.');
      return { rows: PROMPT_CHECKS.map(([name, pattern, advice]) => [name, pattern.test(prompt) ? 'Yes' : `Not found. ${advice}`]) };
    },
    ask: ({ prompt, goal }) => ask('Rewrite this prompt so an AI model gives better, more consistent answers. Keep its intent. Put anything only the author can know in [brackets]. Return the new prompt first, then a short list of what you changed and why. Do not carry out the prompt.', { prompt, problem: goal }),
  },
  {
    id: 'model-benchmark', name: 'AI model benchmark', desc: 'Run one task on three Claude models and compare answers, speed and cost',
    action: 'Run on all models', sends: 'the task, once for each model',
    inputs: [area('task', 'Task', 'Write a JavaScript function that groups an array of objects by a key. Return only the code.', 10)],
    run: async ({ task }) => {
      if (!task.trim()) throw new Error('Enter a task.');
      const results = await Promise.all(AI_MODELS.map(async model => {
        const started = performance.now();
        try {
          const answer = await callAi({ prompt: task, systemPrompt: 'Answer the task directly.', model: model.id });
          return { model, answer, seconds: (performance.now() - started) / 1000 };
        } catch (e) {
          return { model, error: e };
        }
      }));
      if (results.every(r => r.error)) throw results[0].error;
      return {
        table: {
          head: ['Model', 'Seconds', 'Tokens in', 'Tokens out', 'Cost'],
          rows: results.map(({ model, answer, seconds, error }) => (error ? [model.name, 'Failed', '', '', '']
            : [model.name, round(seconds, 1), answer.inputTokens, answer.outputTokens, dollars(requestCost(model, answer.inputTokens, answer.outputTokens))])),
        },
        rows: results.map(({ model, answer, error }) => [model.name, error ? `Failed: ${error.message}` : answer.text]),
      };
    },
  },
  {
    id: 'token-cost', name: 'Token cost calculator', desc: 'Estimate what AI requests cost before you run them',
    inputs: [
      area('prompt', 'Your prompt', 'Summarize this support ticket in two sentences.', 8), num('output', 'Tokens in each answer', 300), num('requests', 'Requests per month', 10000),
      num('inPrice', 'Other model: $ per million input tokens (optional)', ''), num('outPrice', 'Other model: $ per million output tokens (optional)', ''),
    ],
    run: ({ prompt, output, requests, inPrice, outPrice }) => {
      const tokens = estimateTokens(prompt);
      const out = number(output, 'Tokens in each answer', { min: 0 });
      const count = number(requests, 'Requests', { min: 0 });
      const models = [...AI_MODELS];
      if (inPrice && outPrice) models.push({ id: 'other', name: 'Other model', input: number(inPrice, 'Input price', { min: 0 }), output: number(outPrice, 'Output price', { min: 0 }) });
      return {
        rows: [['Prompt size', `About ${tokens} tokens. This is an estimate: code and languages other than English use more.`]],
        table: { head: ['Model', 'One request', 'Per month'], rows: models.map(m => [m.name, dollars(requestCost(m, tokens, out)), dollars(requestCost(m, tokens, out) * count)]) },
      };
    },
  },
  {
    id: 'output-compare', name: 'AI output comparer', desc: 'Compare answers for quality and consistency', sends: 'the question and answers', askLabel: 'Judge with AI',
    inputs: [text('question', 'Question or task', 'What is the capital of Australia?'), area('a', 'Answer A', 'The capital of Australia is Canberra.', 5), area('b', 'Answer B', 'Canberra is the capital. It was chosen in 1908.', 5), area('c', 'Answer C (optional)', '', 5)],
    run: ({ a, b, c }) => {
      const answers = [['A', a], ['B', b], ['C', c]].filter(([, value]) => value.trim());
      if (answers.length < 2) throw new Error('Enter at least two answers.');
      const numbersIn = value => new Set(value.match(/\d[\d,.]*\d|\d/g) ?? []);
      const common = answers.map(([, v]) => numbersIn(v)).reduce((x, y) => new Set([...x].filter(n => y.has(n))));
      const odd = answers.map(([name, v]) => [name, [...numbersIn(v)].filter(n => !common.has(n))]).filter(([, list]) => list.length);
      const pairs = answers.flatMap(([x, vx], i) => answers.slice(i + 1).map(([y, vy]) => [`${x} and ${y} share`, `${similarity(vx, vy)}% of their words`]));
      return {
        rows: [...pairs, ['Numbers not in every answer', odd.map(([name, list]) => `${name}: ${list.join(', ')}`).join('\n') || 'None'], ['Good to know', 'Shared words show consistency, not correctness.']],
        table: { head: ['Answer', 'Words', 'Characters'], rows: answers.map(([name, v]) => [name, words(v).length, v.length]) },
      };
    },
    ask: ({ question, a, b, c }) => ask('Compare these answers to the question. Score each from 1 to 10 for correctness, completeness and clarity, list where they contradict each other, and name the best one. Say when a claim needs checking.', { question, answer_a: a, answer_b: b, answer_c: c }),
  },
  { id: 'agent-builder', name: 'AI agent builder', desc: 'Make your own chat assistant by writing its instructions', screen: true },
  { id: 'prompt-library', name: 'Prompt library', desc: 'Save, version, test and share your prompts', screen: true },
  { id: 'pdf-intelligence', name: 'PDF intelligence', desc: 'Ask questions about a PDF, pull out tables and summarize it', screen: true },
  { id: 'workflow-builder', name: 'AI workflow builder', desc: 'Chain prompts so each step uses the last answer', screen: true },
  {
    id: 'model-router', name: 'Model router', desc: 'Pick a Claude model by task, cost and speed',
    inputs: [
      select('task', 'Task', Object.entries(TASKS).map(([id, [label]]) => [id, label])), select('priority', 'What matters most', [['balance', 'Balance'], ['quality', 'Quality'], ['cost', 'Low cost and speed']]),
      num('tokens', 'Tokens in each prompt', 2000), num('output', 'Tokens in each answer', 500), num('requests', 'Requests per month', 10000),
    ],
    run: ({ task, priority, tokens, output, requests }) => {
      const level = Math.min(2, Math.max(0, TASKS[task][1] + { balance: 0, quality: 1, cost: -1 }[priority]));
      const best = BY_POWER[level];
      const cost = m => dollars(requestCost(m, number(tokens, 'Prompt tokens', { min: 0 }), number(output, 'Answer tokens', { min: 0 })) * number(requests, 'Requests', { min: 0 }));
      return {
        rows: [['Use', best.name], ['Model ID', best.id], ['Why', `It suits ${best.good}.`], ['Before you decide', 'Try 20 real examples on this model and the next cheaper one. Keep the cheaper one if you cannot see a difference.']],
        table: { head: ['Model', 'Per month', 'Good for'], rows: AI_MODELS.map(m => [m.name, cost(m), m.good]) },
      };
    },
  },
  {
    id: 'response-cache', name: 'AI response cache', desc: 'See what caching repeated AI requests saves, and get the code',
    inputs: [select('model', 'Model', modelOptions), num('tokens', 'Tokens in each prompt', 2000), num('output', 'Tokens in each answer', 500), num('requests', 'Requests per month', 50000), num('repeat', 'Repeated requests (%)', 30), num('hours', 'Keep answers for hours', 24)],
    run: ({ model, tokens, output, requests, repeat, hours }) => {
      const chosen = AI_MODELS.find(m => m.id === model);
      const total = requestCost(chosen, number(tokens, 'Prompt tokens', { min: 0 }), number(output, 'Answer tokens', { min: 0 })) * number(requests, 'Requests', { min: 0 });
      const share = number(repeat, 'Repeated requests', { min: 0, max: 100 }) / 100;
      const ttl = number(hours, 'Hours', { min: 0.1 });
      return {
        rows: [
          ['Cost without a cache', `${dollars(total)} per month`], ['Cost with a cache', `${dollars(total * (1 - share))} per month`], ['Saved', `${dollars(total * share)} per month`],
          ['Code for Node.js', `import { createHash } from 'node:crypto';

const cache = new Map(); // Use Redis if you run more than one server.
const MAX_AGE = ${Math.round(ttl * 3600000)}; // ${ttl} hours

export async function cached(request, send) {
  const key = createHash('sha256').update(JSON.stringify(request)).digest('hex');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < MAX_AGE) return hit.answer;
  const answer = await send(request);
  cache.set(key, { at: Date.now(), answer });
  if (cache.size > 5000) cache.delete(cache.keys().next().value);
  return answer;
}

// const answer = await cached(body, body => client.messages.create(body));`],
          ['Be careful', 'Include the user in the request when answers depend on private data, so one person never gets another person’s answer.'],
        ],
      };
    },
  },
];
