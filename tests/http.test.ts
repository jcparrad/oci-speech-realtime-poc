import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { once } from 'node:events';
import { makeServer } from '../src/server/http.ts';
import { createIssuer } from '../src/server/auth.ts';
import { summaryHttpClient } from '../src/server/summary-diagnostics.ts';
import { makeSummary, type SummaryService } from '../src/server/summary.ts';
import type { Glossary } from '../src/server/glossary.ts';

async function fixture(issue: () => Promise<{ token: string; sessionId: string; compartmentId: string }>, glossary?: Glossary, summary?: SummaryService, summaryTimeoutMs?: number, summaryLogger: Parameters<typeof makeServer>[0]['summaryLogger'] = () => {}) {
  const options = { port: 0, publicDir: '/synthetic/no-static-files', issue, glossary, summary, summaryTimeoutMs, summaryLogger };
  const server = makeServer(options);
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  options.port = (server.address() as { port: number }).port;
  const host = `127.0.0.1:${options.port}`;
  const call = (path: string, custom: Record<string, string> = {}, body = '{}', method = 'POST') => new Promise<{ status: number; text: string; cache: string | undefined }>((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port: options.port, method, path,
      headers: { host, origin: `http://${host}`, 'x-speech-poc': '1', 'content-type': 'application/json', ...custom } }, res => {
      let text = ''; res.setEncoding('utf8'); res.on('data', x => { text += x; });
      res.on('end', () => resolve({ status: res.statusCode!, text, cache: res.headers['cache-control'] }));
    });
    req.on('error', error => reject(new Error(`Local fixture ${method} ${path}: ${error.message}`)));
    req.end(method === 'GET' ? undefined : body);
  });
  return { call, close: () => new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve())) };
}
const token = { token: 'synthetic-not-a-jwt', sessionId: 'synthetic', compartmentId: 'synthetic' };

test('local origin, host, method and body checks prevent issuing tokens', async () => {
  let calls = 0;
  const f = await fixture(async () => { calls++; return token; });
  try {
    const rejectedHeaders: Record<string, string>[] = [{ origin: 'https://external.invalid' }, { host: 'external.invalid' }, { 'x-speech-poc': '' }];
    for (const headers of rejectedHeaders) {
      assert.equal((await f.call('/api/speech/session', headers)).status, 403);
    }
    assert.equal((await f.call('/api/speech/session', {}, '{}', 'GET')).status, 405);
    assert.equal((await f.call('/api/speech/session', {}, '{"region":"other"}')).status, 400);
    assert.equal((await f.call('/api/speech/session', {}, 'x'.repeat(129))).status, 413);
    assert.equal(calls, 0);
    const success = await f.call('/api/speech/session');
    assert.equal(success.status, 200); assert.equal(success.cache, 'no-store'); assert.equal(calls, 1);
    assert.equal((await f.call('/api/speech/session')).status, 429);
  } finally { await f.close(); }
});

test('glossary publishing uses the local POST guards and no speech token', async () => {
  let calls = 0;
  const f = await fixture(async () => { throw new Error('Must not issue a token'); }, {
    view: () => ({ status: 'unconfigured', terms: [] }),
    async refresh() { return { status: 'publishing', terms: ['SPOA'] }; },
    async publish(terms) {
      calls++;
      assert.equal(terms, 'SPOA');
      return { status: 'publishing', terms: ['SPOA'] };
    },
  });
  try {
    assert.equal(JSON.parse((await f.call('/api/config', {}, '', 'GET')).text).glossary.status, 'unconfigured');
    assert.equal((await f.call('/api/glossary', { origin: 'https://external.invalid' }, '{"terms":"SPOA"}')).status, 403);
    assert.equal((await f.call('/api/glossary', {}, '{')).status, 400);
    assert.equal((await f.call('/api/glossary', {}, 'x'.repeat(32769))).status, 413);
    assert.equal(calls, 0);
    assert.equal(JSON.parse((await f.call('/api/glossary', {}, '{"terms":"SPOA"}')).text).status, 'publishing');
    assert.equal(calls, 1);
    assert.equal(JSON.parse((await f.call('/api/glossary', {}, '', 'GET')).text).status, 'publishing');
  } finally { await f.close(); }
});
test('configuration does not issue tokens and arbitrary private paths are not served', async () => {
  let calls = 0;
  const f = await fixture(async () => { calls++; return token; });
  try {
    for (const path of ['/.env', '/.secrets/oci/config', '/package.json']) {
      assert.equal((await f.call(path, {}, '', 'GET')).status, 404);
    }
    const config = await f.call('/api/config', {}, '', 'GET');
    assert.equal(JSON.parse(config.text).mode, 'live');
    assert.equal(JSON.parse(config.text).settings.punctuation, 'AUTO');
    assert.equal(config.text.includes('synthetic-not-a-jwt'), false);
    assert.equal(calls, 0);
  } finally { await f.close(); }
});
test('SDK errors are replaced with safe messages instead of serialized credentials', async () => {
  const f = await fixture(async () => { throw { statusCode: 403, token: 'synthetic-secret', headers: { authorization: 'synthetic-secret' } }; });
  try {
    const response = await f.call('/api/speech/session');
    assert.equal(response.status, 502);
    assert.match(response.text, /403/);
    assert.equal(response.text.includes('synthetic-secret'), false);
  } finally { await f.close(); }
});

test('unavailable instance identity returns 503 without exposing SDK details or falling back', async () => {
  const issue = createIssuer({ region: 'sa-bogota-1', compartmentId: 'ocid1.compartment.oc1..synthetic' }, {
    async buildProvider() { throw new Error('synthetic-sensitive-metadata'); },
    makeClient() { throw new Error('Must not create a Speech client'); },
  });
  const f = await fixture(issue);
  try {
    const response = await f.call('/api/speech/session');
    assert.equal(response.status, 503);
    assert.match(response.text, /OCI Compute/);
    assert.equal(response.text.includes('synthetic-sensitive-metadata'), false);
  } finally { await f.close(); }
});

const chicago = { region: 'us-chicago-1' } as const;
const summaryBody = JSON.stringify({ modelId: 'xai.grok-4.7', text: ' Vi una bicicleta. ' });

test('summary advertises models without calling OCI and rejects invalid requests before inference', async () => {
  let calls = 0;
  const summary = makeSummary(chicago, 'synthetic', async (details) => {
    calls++;
    assert.deepEqual(details.servingMode, { servingType: 'ON_DEMAND', modelId: 'xai.grok-4.7' });
    assert.ok('messages' in details.chatRequest);
    const messages = details.chatRequest.messages;
    assert.equal(messages?.[0].role, 'SYSTEM');
    assert.deepEqual(messages?.[1], { role: 'USER', content: [{ type: 'TEXT', text: 'Vi una bicicleta.' }] });
    return { apiFormat: 'GENERIC', timeCreated: new Date(0), choices: [{ index: 0, finishReason: 'stop', message: {
      role: 'ASSISTANT', content: [{ type: 'TEXT', text: 'La persona manifestó que vio una bicicleta.' }],
    } }] };
  });
  const f = await fixture(async () => { throw new Error('Must not issue a Speech token'); }, undefined, summary);
  try {
    const config = JSON.parse((await f.call('/api/config', {}, '', 'GET')).text).summary;
    assert.equal(config.suggestedModel, 'xai.grok-4.20-0309-non-reasoning');
    assert.equal(config.families.length, 5);
    assert.match(config.families[0].models.at(-1).unavailable, /Responses API/);
    assert.equal((await f.call('/api/summary', { origin: 'https://external.invalid' }, summaryBody)).status, 403);
    assert.equal((await f.call('/api/summary', {}, '', 'GET')).status, 405);
    assert.equal((await f.call('/api/summary', {}, '{')).status, 400);
    assert.equal((await f.call('/api/summary', {}, JSON.stringify({ modelId: 'xai.grok-4.7', text: 'x'.repeat(16001) }))).status, 413);
    assert.equal((await f.call('/api/summary', {}, 'x'.repeat(102401))).status, 413);
    for (const modelId of ['otro-modelo', 'xai.grok-4.20-multi-agent-0309', 'cohere.command-a-reasoning']) {
      assert.equal((await f.call('/api/summary', {}, JSON.stringify({ modelId, text: 'Vi una bicicleta.' }))).status, 400);
    }
    assert.equal(calls, 0);
    const reply = await f.call('/api/summary', {}, summaryBody);
    assert.equal(reply.status, 200);
    assert.equal(reply.cache, 'no-store');
    assert.deepEqual(JSON.parse(reply.text), { modelId: 'xai.grok-4.7', summary: 'La persona manifestó que vio una bicicleta.' });
    assert.equal(calls, 1);
  } finally { await f.close(); }
});

test('summary bounds concurrent work, cancels overdue inference and suppresses OCI error details', async () => {
  let started!: () => void;
  let aborted = false;
  const start = new Promise<void>(resolve => { started = resolve; });
  const summary = makeSummary(chicago, 'synthetic', async (_details, signal) => {
    started();
    signal.addEventListener('abort', () => { aborted = true; }, { once: true });
    return new Promise(() => {});
  });
  const f = await fixture(async () => token, undefined, summary, 200);
  try {
    const outstanding = f.call('/api/summary', {}, summaryBody);
    await start;
    assert.equal((await f.call('/api/summary', {}, summaryBody)).status, 429);
    assert.equal((await outstanding).status, 504);
    assert.equal(aborted, true);
  } finally { await f.close(); }
  for (const statusCode of [401, 429, 500]) {
    const service = makeSummary(chicago, 'synthetic', async () => { throw { statusCode, prompt: 'sensitive-synthetic' }; });
    const f = await fixture(async () => token, undefined, service);
    try {
      const response = await f.call('/api/summary', {}, summaryBody);
      assert.equal(response.status, statusCode === 429 ? 429 : 502);
      assert.doesNotMatch(response.text, /sensitive-synthetic/);
    } finally { await f.close(); }
  }
});

test('Cohere uses dedicated or on-demand mode and extracts the V2 text response', async () => {
  const endpointId = 'ocid1.generativeaiendpoint.oc1.us-chicago-1.synthetic';
  const models = ['cohere.command-a-reasoning', 'cohere.command-a-03-2025'];
  let index = 0;
  const summary = makeSummary({ ...chicago, cohereEndpointId: endpointId }, 'synthetic', async details => {
    const modelId = models[index++];
    assert.deepEqual(details.servingMode, index === 1
      ? { servingType: 'DEDICATED', endpointId } : { servingType: 'ON_DEMAND', modelId });
    assert.equal(details.chatRequest.apiFormat, 'COHEREV2');
    const content = [{ type: 'TEXT', text: 'La persona relató el hecho.' }];
    return { apiFormat: 'COHEREV2', id: 'synthetic', finishReason: 'COMPLETE', message: { role: 'ASSISTANT', content } } as Awaited<ReturnType<Parameters<typeof makeSummary>[2]>>;
  });
  for (const modelId of models) {
    assert.equal(await summary.generate(modelId, 'Relato ficticio.', new AbortController().signal), 'La persona relató el hecho.');
  }
  const ashburn = makeSummary({ region: 'us-ashburn-1' }, 'synthetic', async () => { throw new Error('Do not call'); });
  await assert.rejects(ashburn.generate(models[1], 'Relato ficticio.', new AbortController().signal), /no está habilitado/);
});

test('all published selectable models map to an actual chat request', async () => {
  const requested: string[] = [];
  const output = [{ type: 'TEXT', text: 'La persona relató el hecho.' }];
  const message = { role: 'ASSISTANT', content: output };
  const summary = makeSummary(chicago, 'synthetic', async details => {
    assert.ok('modelId' in details.servingMode);
    const modelId = details.servingMode.modelId;
    requested.push(modelId);
    if (modelId.startsWith('cohere.')) {
      assert.equal(details.chatRequest.apiFormat, 'COHEREV2');
      return { apiFormat: 'COHEREV2', id: 'synthetic', finishReason: 'COMPLETE', message } as Awaited<ReturnType<Parameters<typeof makeSummary>[2]>>;
    }
    assert.equal(details.chatRequest.apiFormat, 'GENERIC');
    return { apiFormat: 'GENERIC', timeCreated: new Date(0), choices: [{ index: 0, finishReason: 'stop', message }] };
  });
  const available = summary.catalog.families.flatMap(family => family.models.filter(model => !model.unavailable));
  for (const model of available) {
    assert.equal(await summary.generate(model.id, 'Relato ficticio.', new AbortController().signal), output[0].text);
  }
  assert.equal(available.length, 15);
  assert.deepEqual(requested, available.map(model => model.id));
});

test('Ashburn enables the eight chat models available on demand with this integration', () => {
  const summary = makeSummary({ region: 'us-ashburn-1' }, 'synthetic', async () => { throw new Error('Do not call'); });
  const enabled = summary.catalog.families
    .map(family => [family.id, family.models.filter(model => !model.unavailable).map(model => model.id)] as const)
    .filter(([, models]) => models.length);
  assert.deepEqual(enabled, [
    ['grok', ['xai.grok-4.20-0309-non-reasoning', 'xai.grok-4.7', 'xai.grok-4.6', 'xai.grok-4.3',
      'xai.grok-4.20-0309-reasoning']],
    ['gemini', ['google.gemini-2.5-pro', 'google.gemini-2.5-flash', 'google.gemini-2.5-flash-lite']],
  ]);
});

test('summary explains OCI status 404 and correlates a safe log without the submitted text', async () => {
  const opcRequestId = 'd84a17368b87386558fdbcd90f2fa890';
  const service = makeSummary({ region: 'us-ashburn-1' }, 'synthetic', async () => {
    throw { statusCode: 404, serviceCode: 'NotAuthorizedOrNotFound', opcRequestId,
      message: 'payload-synthetic-private', headers: { authorization: 'synthetic-value' } };
  });
  const entries: Record<string, unknown>[] = [];
  const f = await fixture(async () => token, undefined, service, undefined, entry => entries.push(entry));
  try {
    const response = await f.call('/api/summary', {}, summaryBody);
    assert.equal(response.status, 502);
    const { error, reference } = JSON.parse(response.text);
    assert.match(error, /HTTP OCI 404 \(NotAuthorizedOrNotFound\)/);
    assert.match(error, /compartimento/);
    assert.match(reference, /^[a-f0-9-]{36}$/);
    const entry = entries[0];
    assert.equal(entry.event, 'summary_failed');
    assert.equal(entry.reference, reference);
    assert.equal(entry.region, 'us-ashburn-1');
    assert.equal(entry.modelId, 'xai.grok-4.7');
    assert.equal(entry.httpStatus, 404);
    assert.equal(entry.opcRequestId, opcRequestId);
    assert.doesNotMatch(JSON.stringify(entry) + response.text, /bicicleta|payload-synthetic-private|synthetic-value|authorization/);
    assert.equal(entries.length, 1);
  } finally { await f.close(); }
});

test('inference transport strips response content before OCI SDK can log it', async () => {
  const originalResponse = new Response(JSON.stringify({ code: 'InvalidParameter',
    message: 'private-declaration-and-raw-prompt' }), {
    status: 400,
    headers: { 'opc-request-id': 'not/a/real/identifier!', 'authorization': 'synthetic-value' },
  });
  const client = summaryHttpClient({ async send() { return originalResponse; } });
  const response = await client.send({} as Parameters<typeof client.send>[0]);
  assert.equal(response.status, 400);
  assert.equal(response.headers.get('opc-request-id'), null);
  assert.equal(response.headers.get('authorization'), null);
  const body = await response.text();
  assert.equal(JSON.parse(body).code, 'InvalidParameter');
  assert.doesNotMatch(body, /private-declaration|raw-prompt/);
  const success = new Response('synthetic-success');
  const passthrough = summaryHttpClient({ async send() { return success; } });
  assert.equal(await passthrough.send({} as Parameters<typeof client.send>[0]), success);
});
