import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, chmod, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseConfig, loadConfig } from '../src/server/config.ts';

const env = 'OCI_REGION=sa-bogota-1\nOCI_COMPARTMENT_ID=ocid1.compartment.oc1..synthetic\n';
test('instance configuration requires an explicit compartment and Bogota without other identity fields', () => {
  assert.deepEqual(parseConfig(env), { region: 'sa-bogota-1', compartmentId: 'ocid1.compartment.oc1..synthetic' });
  for (const text of ['', env.replace('sa-bogota-1', 'us-ashburn-1'), env.replace('synthetic', 'REEMPLAZAR'),
    env.replace('compartment', 'tenancy'), env + 'OCI_REGION=sa-bogota-1\n',
    env.replace('synthetic', '..'), env.replace('synthetic', 'abc'),
    env + 'OCI_CONFIG_FILE=/synthetic/never-open\n', env + 'OCI_CONFIG_PROFILE=DEFAULT\n',
    env + 'key_file=/synthetic/never-open\n', env + 'OCI_AUTH=api_key\n',
    env.replace('ocid1.compartment.oc1..synthetic', '"ocid1.compartment.oc1..synthetic"')]) {
    assert.throws(() => parseConfig(text));
  }
});
test('configuration errors do not echo supplied values', () => {
  for (const text of [env + 'TOKEN=synthetic-sensitive-value\n', env.replace('sa-bogota-1', 'synthetic-sensitive-value')]) {
    assert.throws(() => parseConfig(text), error => error instanceof Error && !error.message.includes('synthetic-sensitive-value'));
  }
});
test('only the app-root .env is loaded; missing config cannot inherit process environment', async () => {
  const root = await mkdtemp(join(tmpdir(), 'speech-instance-config-'));
  const original = process.env.OCI_REGION;
  process.env.OCI_REGION = 'us-ashburn-1';
  try {
    await assert.rejects(loadConfig(root), /No se pudo abrir/);
    await writeFile(join(root, '.env'), env, { mode: 0o600 });
    assert.equal((await loadConfig(root)).region, 'sa-bogota-1');
    if (process.platform !== 'win32') {
      await chmod(join(root, '.env'), 0o644);
      await assert.rejects(loadConfig(root), /permisos 600/);
      await rm(join(root, '.env'));
      await writeFile(join(root, 'synthetic-env'), env, { mode: 0o600 });
      await symlink(join(root, 'synthetic-env'), join(root, '.env'));
      await assert.rejects(loadConfig(root), /No se pudo abrir/);
    }
  } finally {
    if (original === undefined) delete process.env.OCI_REGION; else process.env.OCI_REGION = original;
    await rm(root, { recursive: true, force: true });
  }
});

test('GenAI configuration is optional, regional and accepts a dedicated endpoint only in that region', () => {
  assert.equal(parseConfig(env).summary, undefined);
  const configured = env + 'OCI_GENAI_REGION=us-chicago-1\n';
  assert.equal(parseConfig(configured).summary?.region, 'us-chicago-1');
  assert.equal(parseConfig(configured + 'OCI_GENAI_COHERE_REASONING_ENDPOINT_ID=ocid1.generativeaiendpoint.oc1.us-chicago-1.synthetic\n')
    .summary?.cohereEndpointId, 'ocid1.generativeaiendpoint.oc1.us-chicago-1.synthetic');
  for (const text of [env + 'OCI_GENAI_REGION=sa-bogota-1\n',
    env + 'OCI_GENAI_COMPARTMENT_ID=ocid1.compartment.oc1..synthetic\n',
    configured + 'OCI_GENAI_COMPARTMENT_ID=synthetic\n',
    configured + 'OCI_GENAI_COHERE_REASONING_ENDPOINT_ID=ocid1.generativeaiendpoint.oc1.us-phoenix-1.synthetic\n']) {
    assert.throws(() => parseConfig(text));
  }
});
