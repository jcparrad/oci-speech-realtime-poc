import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { models, type AIServiceSpeechClient } from 'oci-aispeech';
import { parseConfig } from '../src/server/config.ts';
import { glossaryTerms, openGlossary } from '../src/server/glossary.ts';

const env = 'OCI_REGION=sa-bogota-1\nOCI_COMPARTMENT_ID=ocid1.compartment.oc1..synthetic\n';
const config = parseConfig(env);
const firstId = 'ocid1.speechcustomization.oc1.bog.fake0001';
const secondId = 'ocid1.speechcustomization.oc1.bog.fake0002';
const response = (id: string, lifecycleState: models.Customization.LifecycleState) => ({
  etag: 'synthetic', opcRequestId: 'synthetic',
  customization: { id, lifecycleState, compartmentId: config.compartmentId, modelDetails: {} },
});

test('optional OCID and glossary entries are validated without replacing the base configuration', () => {
  assert.equal(config.customizationId, undefined);
  assert.equal(parseConfig(env + 'OCI_SPEECH_CUSTOMIZATION_ID=\n').customizationId, undefined);
  assert.equal(parseConfig(env + `OCI_SPEECH_CUSTOMIZATION_ID=${firstId}\n`).customizationId, firstId);
  assert.throws(() => parseConfig(env + 'OCI_SPEECH_CUSTOMIZATION_ID=synthetic-bad\n'), /OCID/);
  assert.deepEqual(glossaryTerms(' SPOA\r\nspoa\nQuibdo\u0301\nhurto calificado\n'), ['SPOA', 'Quibdó', 'hurto calificado']);
  assert.throws(() => glossaryTerms('   '), /términos/);
  assert.throws(() => glossaryTerms('x'.repeat(121)), /120/);
});

test('publishes an entity list, resumes polling after restart and keeps an active revision when the next one fails', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'speech-glossary-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'state.json');
  let creatingId = firstId;
  let checkedId = firstId;
  let nextState = 'ACTIVE' as models.Customization.LifecycleState;
  const client: Pick<AIServiceSpeechClient, 'createCustomization' | 'getCustomization'> = {
    async createCustomization(request) {
      assert.equal(request.createCustomizationDetails.modelDetails.languageCode, 'es-ES');
      assert.equal(request.createCustomizationDetails.compartmentId, config.compartmentId);
      const serialized = JSON.parse(JSON.stringify(models.CreateCustomizationDetails.getJsonObj(request.createCustomizationDetails)));
      assert.match(serialized.displayName, /^[A-Za-z0-9_-]+$/);
      assert.equal(serialized.displayName, `glosario-demo-speech-${request.opcRetryToken}`);
      const dataset = serialized.trainingDataset as models.EntityListDataset;
      assert.equal(dataset.datasetType, 'ENTITY_LIST');
      assert.equal(dataset.entityList?.length, 1);
      assert.equal(dataset.entityList?.[0].entityType, 'terminofiscalia');
      assert.ok(dataset.referenceExamples?.length);
      assert.ok(dataset.referenceExamples?.every(example => example.includes('<TERMINOFISCALIA>')));
      assert.deepEqual(dataset.entityList?.[0].entities?.map(item => item.entityValue),
        creatingId === firstId ? ['SPOA', 'Quibdó'] : ['hurto calificado']);
      return response(creatingId, 'CREATING' as models.Customization.LifecycleState);
    },
    async getCustomization(request) {
      assert.equal(request.customizationId, checkedId);
      return response(checkedId, nextState);
    },
  };
  let now = 1000;
  const open = () => openGlossary(config, path, async () => client, () => now);
  let glossary = await open();
  assert.equal(glossary.view().status, 'unconfigured');
  const first = await glossary.publish('SPOA\nQuibdó');
  assert.equal(first.status, 'publishing');
  assert.equal(first.customizationId, undefined);
  await assert.rejects(glossary.publish('otro término'), /en curso/);
  if (process.platform !== 'win32') assert.equal((await stat(path)).mode & 0o777, 0o600);

  glossary = await open();
  assert.equal((await glossary.refresh()).customizationId, firstId);
  creatingId = secondId;
  checkedId = secondId;
  const second = await glossary.publish('hurto calificado');
  assert.equal(second.customizationId, firstId);
  now += 4000;
  nextState = 'FAILED' as models.Customization.LifecycleState;
  const result = await glossary.refresh();
  assert.equal(result.status, 'failed');
  assert.equal(result.customizationId, firstId);
});

test('publication rejection retains the OCI request reference and omits the upstream message and submitted data', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'speech-glossary-diagnostic-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const glossary = await openGlossary(config, join(dir, 'state.json'), async () => ({
    async createCustomization() {
      throw Object.assign(new Error('Invalid entityType for SPOA followed by an identifier ocid1.speechcustomization.oc1..fake0001'), {
        statusCode: 400, serviceCode: 'InvalidParameter', opcRequestId: 'synthetic-request/reference',
      });
    },
    async getCustomization() { throw new Error('Must not poll a rejected publication'); },
  }));
  const result = await glossary.publish('SPOA');
  assert.equal(result.status, 'failed');
  assert.match(result.message ?? '', /tipo de entidad.*HTTP 400 \(InvalidParameter\).*Invalid entityType for \[término omitido\].*synthetic-request\/reference/);
  assert.doesNotMatch(result.message ?? '', /fake0001|SPOA/);
});

test('validation details with credentials or request payloads remain hidden', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'speech-glossary-private-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const messages = ['Authorization: Bearer synthetic-value', 'Rejected payload {"sample":"synthetic-value"}'];
  const glossary = await openGlossary(config, join(dir, 'state.json'), async () => ({
    async createCustomization() { throw Object.assign(new Error(messages.shift()), { statusCode: 400 }); },
    async getCustomization() { throw new Error('Must not poll a rejected publication'); },
  }));
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await glossary.publish('SPOA');
    assert.match(result.message ?? '', /HTTP 400/);
    assert.doesNotMatch(result.message ?? '', /Detalle de OCI|synthetic-value/);
  }
});

test('a lost create response can be retried after restart with the same token and no parallel publication', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'speech-glossary-retry-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'state.json');
  let release!: () => void;
  const firstAttempt = new Promise<void>(resolve => { release = resolve; });
  const retryTokens: Array<string | undefined> = [];
  const displayNames: Array<string | undefined> = [];
  const client: Pick<AIServiceSpeechClient, 'createCustomization' | 'getCustomization'> = {
    async createCustomization(request) {
      retryTokens.push(request.opcRetryToken);
      displayNames.push(request.createCustomizationDetails.displayName);
      if (retryTokens.length === 1) {
        await firstAttempt;
        throw new Error('synthetic server failure with private data');
      }
      return response(firstId, 'ACTIVE' as models.Customization.LifecycleState);
    },
    async getCustomization() { throw new Error('Must not poll without an id'); },
  };
  const open = () => openGlossary(config, path, async () => client);
  let glossary = await open();
  const first = glossary.publish('SPOA');
  await assert.rejects(glossary.publish('Quibdó'), /en curso/);
  release();
  const failed = await first;
  assert.equal(failed.status, 'retry');
  assert.doesNotMatch(failed.message ?? '', /private data/);
  glossary = await open();
  assert.deepEqual(glossary.view().terms, ['SPOA']);
  await assert.rejects(glossary.publish('Quibdó'), /misma lista/);
  assert.equal((await glossary.publish('SPOA')).customizationId, firstId);
  assert.ok(retryTokens[0]);
  assert.deepEqual(retryTokens, [retryTokens[0], retryTokens[0]]);
  assert.deepEqual(displayNames, retryTokens.map(value => `glosario-demo-speech-${value}`));
});
