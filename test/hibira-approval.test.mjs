import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateText, tool } from 'ai';
import { MockLanguageModelV3 } from 'ai/test';
import { z } from 'zod';
import { hibiraApproval } from '../ai-sdk.js';

const usage = { inputTokens: { total: 1 }, outputTokens: { total: 1 } };
const toolCallTurn = (name, input) => ({
  content: [{ type: 'tool-call', toolCallId: 'tc1', toolName: name, input: JSON.stringify(input) }],
  finishReason: { unified: 'tool-calls', raw: undefined },
  usage,
  warnings: [],
});
const textTurn = (text) => ({ content: [{ type: 'text', text }], finishReason: { unified: 'stop', raw: undefined }, usage, warnings: [] });

function stubHibira(final) {
  const calls = [];
  let polls = 0;
  const fetch = async (url, init) => {
    calls.push({ url: String(url), method: init.method, auth: init.headers.Authorization, body: init.body ? JSON.parse(init.body) : undefined });
    const json = (v) => new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (init.method === 'POST') return json({ approval_id: 'apr_1', url: 'https://hibira.io/a/apr_1', status: 'pending', expires_at: new Date(Date.now() + 60_000).toISOString() });
    polls++;
    return json(polls < 2 ? { approval_id: 'apr_1', status: 'pending' } : { approval_id: 'apr_1', ...final });
  };
  return { fetch, calls };
}

async function run(final, opts = {}) {
  const { fetch, calls } = stubHibira(final);
  const ran = [];
  const prompts = [];
  let n = 0;
  const model = new MockLanguageModelV3({
    doGenerate: async (o) => (prompts.push(o.prompt), ++n === 1 ? toolCallTurn(opts.tool || 'refund', { order: 1042 }) : textTurn('done')),
  });
  const tools = {
    refund: tool({ inputSchema: z.object({ order: z.number() }), execute: async ({ order }) => (ran.push(order), { refunded: order }) }),
    lookup: tool({ inputSchema: z.object({ order: z.number() }), execute: async ({ order }) => (ran.push(order), { order }) }),
  };
  const links = [];
  const result = await generateText({
    model,
    tools,
    prompt: 'Refund 1042',
    toolApproval: hibiraApproval({ appId: 'app_1', token: 'tok', tools: ['refund'], fetch, onRequest: (r) => links.push(r.url) }),
    stopWhen: () => n >= 2,
  });
  return { result, ran, calls, links, prompts };
}

test('hibiraApproval: approved call runs after the person approves', async () => {
  const { ran, calls, links, result } = await run({ status: 'approved', answered_by: { name: 'Ann' } });
  assert.deepEqual(ran, [1042]);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].url, 'https://hibira.io/api/v1/apps/app_1/approvals');
  assert.equal(calls[0].auth, 'Bearer tok');
  assert.equal(calls[0].body.title, 'Run refund?');
  assert.match(calls[0].body.details, /1042/);
  assert.match(calls[1].url, /\/approvals\/apr_1\?wait=\d+$/);
  assert.deepEqual(links, ['https://hibira.io/a/apr_1']);
  assert.equal(result.text, 'done');
});

test('hibiraApproval: rejected call does not run and the model hears why', async () => {
  const { ran, prompts } = await run({ status: 'rejected', comment: 'wrong order', answered_by: { email: 'ann@example.com' } });
  assert.deepEqual(ran, []);
  assert.match(JSON.stringify(prompts.at(-1)), /wrong order/);
});

test('hibiraApproval: tools not listed run without asking', async () => {
  const { ran, calls } = await run({ status: 'rejected' }, { tool: 'lookup' });
  assert.deepEqual(ran, [1042]);
  assert.equal(calls.length, 0);
});

test('hibiraApproval: needs an app and a token', () => {
  assert.throws(() => hibiraApproval({ appId: 'a', token: '' }), /token/);
  assert.throws(() => hibiraApproval({ appId: '', token: 't' }), /appId/);
});
