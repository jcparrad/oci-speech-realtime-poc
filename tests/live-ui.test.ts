import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import type { SummaryCatalog } from '../src/shared/summary.ts';
import type { GlossaryView } from '../src/shared/settings.ts';

// Browser boundaries are replaced only in this test bundle. No microphone or OCI access.
const result = await build({ entryPoints: ['src/client/app.ts'], bundle: true, platform: 'browser',
  format: 'iife', target: 'es2022', write: false, plugins: [{
    name: 'test-browser-boundaries', setup(builder) {
      builder.onResolve({ filter: /^\.\/(audio|connection)\.ts$/ }, args =>
        args.importer.endsWith('/client/app.ts') ? { path: args.path, namespace: 'test-only' } : undefined);
      builder.onLoad({ filter: /.*/, namespace: 'test-only' }, args => ({ contents: args.path === './audio.ts' ? `
        export class Microphone {
          async prepare() { globalThis.io.calls.push('microphone.prepare'); if (globalThis.io.micError) throw globalThis.io.micError; }
          start() { globalThis.io.calls.push('microphone.start'); }
          async stop() { return globalThis.io.flushed; }
          dispose() { globalThis.io.calls.push('microphone.dispose'); }
        }` : `
        export class SpeechConnection {
          constructor(receive) { globalThis.io.receive = receive; }
          async open(_token, customizationId) {
            globalThis.io.calls.push('websocket.open');
            globalThis.io.customizationId = customizationId;
            await globalThis.io.connected;
          }
          async requestFinal() { globalThis.io.calls.push('websocket.final'); globalThis.io.onFinal?.(); }
          close() { globalThis.io.calls.push('websocket.close'); }
        }` }));
    },
  }] });

const demoCustomization = 'ocid1.speechcustomization.oc1..synthetic';
async function fixture(mode: unknown = 'live', micError?: Error, tokenError = false, glossary?: GlossaryView, summary?: SummaryCatalog) {
  const elements = new Map<string, any>();
  const element = (id: string) => {
    if (!elements.has(id)) elements.set(id, {
      textContent: '', value: '', checked: false, disabled: false, hidden: false, dataset: {}, classList: { toggle() {} },
      listeners: new Map<string, () => unknown>(),
      addEventListener(name: string, fn: () => unknown) { this.listeners.set(name, fn); },
      replaceChildren(...options: { value: string; text: string }[]) { this.options = options; this.value = options[0]?.value ?? ''; },
      async click() { if (!this.disabled) await this.listeners.get('click')?.(); },
    });
    return elements.get(id);
  };
  let connect!: () => void;
  const io = { calls: [] as string[], micError, flushed: true, onFinal: undefined as (() => void) | undefined,
    summaryResponse: Promise.resolve({ modelId: 'xai.grok-4.7', summary: 'La persona manifestó que vio una bicicleta.' }),
    sent: [] as { modelId: string; text: string }[], customizationId: undefined as string | undefined, receive: (_value: unknown) => {},
    connected: new Promise<void>(resolve => { connect = resolve; }) };
  runInNewContext(result.outputFiles[0].text, {
    io, Error, Date, AbortController, clearTimeout, setInterval() { return 0; },
    setTimeout(fn: () => void, ms: number) { return setTimeout(fn, ms === 5000 ? 0 : ms); },
    Option: function (text: string, value: string) { return { text, value }; },
    document: { getElementById: element, querySelector: (id: string) => element(id.slice(1)) }, window: { addEventListener() {} },
    async fetch(path: string, options?: { method: string; body: string }) {
      io.calls.push(path);
      if (path === '/api/config') return { ok: true, async json() { return { mode, glossary, summary }; } };
      if (path === '/api/glossary') {
        assert.equal(options?.method, 'POST');
        assert.deepEqual(JSON.parse(options!.body), { terms: 'SPOA\nQuibdó' });
        return { ok: true, async json() { return { status: 'active', customizationId: demoCustomization, terms: ['SPOA', 'Quibdó'] }; } };
      }
      if (path === '/api/summary') {
        io.sent.push(JSON.parse(options!.body));
        return { ok: true, async json() { return io.summaryResponse; } };
      }
      assert.equal(path, '/api/speech/session');
      return { ok: !tokenError, async json() { return tokenError ? { error: 'Autorización rechazada.' } :
        { token: 'synthetic-not-a-jwt', compartmentId: 'synthetic' }; } };
    },
  });
  await new Promise(resolve => setImmediate(resolve));
  return { element, io, connect };
}

test('dictation waits for microphone, token and connection; only received results become text', async () => {
  const f = await fixture();
  assert.equal(f.element('start').disabled, false);
  assert.equal(f.element('final').textContent, '');
  const starting = f.element('start').click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.element('session-state').textContent, 'Conectando');
  assert.equal(f.element('final').textContent, '');
  assert.equal(f.io.calls.includes('microphone.start'), false);
  f.connect(); await starting;
  assert.deepEqual(f.io.calls, ['/api/config', 'microphone.prepare', '/api/speech/session', 'websocket.open', 'microphone.start']);
  assert.equal(f.element('session-state').textContent, 'Escuchando');
  const segment = { transcription: 'Frase recibida del servicio.', startTimeInMs: 0, endTimeInMs: 1000 };
  f.io.receive({ event: 'RESULT', transcriptions: [{ ...segment, isFinal: false }] });
  assert.equal(f.element('partial').textContent, segment.transcription);
  assert.equal(f.element('final').textContent, '');
  f.io.receive({ event: 'RESULT', transcriptions: [{ ...segment, isFinal: true }] });
  assert.equal(f.element('final').textContent, segment.transcription);
  assert.equal(f.element('partial').textContent, '');
});

test('editor publishes terms and uses the returned customization only when selected', async () => {
  for (const enabled of [false, true]) {
    const f = await fixture('live', undefined, false, { status: 'unconfigured', terms: [] });
    const use = f.element('use-glossary');
    assert.equal(use.disabled, true);
    const editor = f.element('glossary-terms');
    editor.value = 'SPOA\nQuibdó';
    editor.listeners.get('input')();
    await f.element('publish-glossary').click();
    assert.equal(use.disabled, false);
    assert.equal(use.checked, false);
    use.checked = enabled;
    const starting = f.element('start').click();
    assert.equal(use.disabled, true);
    f.connect();
    await starting;
    assert.equal(f.io.customizationId, enabled ? demoCustomization : undefined);
  }
});

test('unsupported or missing server mode leaves dictation disabled without a fallback', async () => {
  for (const mode of ['unsupported', null, {}]) {
    const f = await fixture(mode);
    assert.equal(f.element('start').disabled, true);
    await f.element('start').click();
    assert.equal(f.element('final').textContent, '');
    assert.deepEqual(f.io.calls, ['/api/config']);
  }
});

test('denied microphone permission stops before token and connection, with no generated text', async () => {
  const f = await fixture('live', Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));
  await f.element('start').click();
  assert.match(f.element('status').textContent, /Permite el micrófono/);
  assert.equal(f.element('final').textContent, '');
  assert.equal(f.io.calls.includes('/api/speech/session'), false);
  assert.equal(f.io.calls.includes('microphone.dispose'), true);
});

test('authorization errors release the microphone without opening a connection or generating text', async () => {
  const f = await fixture('live', undefined, true);
  await f.element('start').click();
  assert.equal(f.element('status').textContent, 'Autorización rechazada.');
  assert.equal(f.element('final').textContent, '');
  assert.equal(f.io.calls.includes('websocket.open'), false);
  assert.equal(f.io.calls.includes('microphone.dispose'), true);
});

const defaultSummaryModel = 'xai.grok-4.20-0309-non-reasoning';
const summaryCatalog: SummaryCatalog = { suggestedModel: defaultSummaryModel, families: [
  { id: 'grok', label: 'xAI Grok', processor: 'xAI', models: [
    { id: defaultSummaryModel, label: 'Grok 4.20 sin razonamiento' },
    { id: 'xai.grok-4.7', label: 'Grok 4.7' },
    { id: 'xai.multi', label: 'Multi-Agent', unavailable: 'Ruta pendiente.' },
  ] },
  { id: 'cohere', label: 'Cohere Command', processor: 'OCI', models: [
    { id: 'cohere.command', label: 'Command A' },
  ] },
  { id: 'llama', label: 'Meta Llama', processor: 'OCI', models: [
    { id: 'meta.test', label: 'Llama', unavailable: 'Requiere endpoint dedicado.' },
  ] },
] };
const resultSegment = (transcription: string, isFinal = true) => ({
  event: 'RESULT', transcriptions: [{ transcription, isFinal, startTimeInMs: 0, endTimeInMs: 1000 }],
});

test('summary filters models by family and sends consolidated text only after explicit generation', async () => {
  const f = await fixture('live', undefined, false, undefined, summaryCatalog);
  const family = f.element('summary-family'), model = f.element('summary-model'), button = f.element('generate-summary');
  assert.equal(family.value, 'grok');
  assert.deepEqual(Array.from(family.options, (option: { value: string }) => option.value), ['grok', 'cohere']);
  assert.deepEqual(Array.from(model.options, (option: { value: string }) => option.value), [defaultSummaryModel, 'xai.grok-4.7']);
  assert.equal(model.value, defaultSummaryModel);
  assert.match(f.element('summary-notice').textContent, /xAI/);
  assert.equal(button.disabled, true);
  family.value = 'cohere'; family.listeners.get('change')();
  assert.deepEqual(Array.from(model.options, (option: any) => option.value), ['cohere.command']);
  family.value = 'grok'; family.listeners.get('change')();
  for (const paragraph of ['Vi una bicicleta.', 'No vi quién se la llevó.']) {
    const starting = f.element('start').click(); f.connect(); await starting;
    f.io.receive(resultSegment('Texto provisional.', false));
    assert.equal(button.disabled, true);
    f.io.onFinal = () => f.io.receive(resultSegment(paragraph));
    const stopping = f.element('stop').click();
    assert.equal(button.disabled, true);
    await stopping;
  }
  assert.equal(f.io.sent.length, 0);
  model.value = 'xai.multi'; model.listeners.get('change')();
  assert.equal(button.disabled, true);
  model.value = 'xai.grok-4.7'; model.listeners.get('change')();
  await button.click();
  assert.deepEqual(f.io.sent, [{ modelId: 'xai.grok-4.7', text: 'Vi una bicicleta. No vi quién se la llevó.' }]);
  assert.equal(f.element('summary-used-model').textContent, 'Grok 4.7');
  assert.match(f.element('summary-draft').textContent, /bicicleta/);
});

test('stopping without an additional final enables summary and clearing discards a late response', async () => {
  const f = await fixture('live', undefined, false, undefined, summaryCatalog);
  const start = f.element('start'), button = f.element('generate-summary');
  const starting = start.click(); f.connect(); await starting;
  f.io.receive(resultSegment('Vi una bicicleta.'));
  await f.element('stop').click();
  assert.equal(button.disabled, false);
  assert.match(f.element('status').textContent, /no envió un resultado final adicional/);
  let finish!: (result: { modelId: string; summary: string }) => void;
  f.io.summaryResponse = new Promise(resolve => { finish = resolve; });
  const generating = button.click();
  assert.equal(button.disabled, true);
  await f.element('clear').click();
  finish({ modelId: defaultSummaryModel, summary: 'Borrador anterior.' });
  await generating;
  assert.equal(f.element('summary-result').hidden, true);
  assert.equal(f.element('summary-draft').textContent, '');
});

test('stopping with a trailing provisional result enables summary of confirmed text only', async () => {
  const f = await fixture('live', undefined, false, undefined, summaryCatalog);
  const starting = f.element('start').click(); f.connect(); await starting;
  f.io.receive(resultSegment('Vi una bicicleta.'));
  f.io.receive({ event: 'RESULT', transcriptions: [{ ...resultSegment('Texto provisional.', false).transcriptions[0],
    startTimeInMs: 1000, endTimeInMs: 2000 }] });
  const button = f.element('generate-summary');
  const stopping = f.element('stop').click();
  assert.equal(button.disabled, true);
  await stopping;
  assert.equal(f.element('partial').textContent, 'Texto provisional.');
  assert.equal(button.disabled, false);
  assert.match(f.element('summary-availability').textContent, /fragmento en gris quedará fuera/);
  assert.equal(f.io.sent.length, 0);
  f.io.summaryResponse = Promise.resolve({ modelId: defaultSummaryModel, summary: 'La persona manifestó que vio una bicicleta.' });
  await button.click();
  assert.deepEqual(f.io.sent, [{ modelId: defaultSummaryModel, text: 'Vi una bicicleta.' }]);
});

test('a provisional-only transcript or interrupted audio keeps summary disabled', async () => {
  for (const flushed of [true, false]) {
    const f = await fixture('live', undefined, false, undefined, summaryCatalog);
    const starting = f.element('start').click(); f.connect(); await starting;
    f.io.receive(resultSegment(flushed ? 'Provisional.' : 'Texto final.', !flushed));
    f.io.flushed = flushed;
    await f.element('stop').click();
    assert.equal(f.element('generate-summary').disabled, true);
    assert.match(f.element('summary-availability').textContent, flushed ? /solo quedó texto provisional/i : /audio se interrumpió/);
    assert.equal(f.io.sent.length, 0);
  }
});
