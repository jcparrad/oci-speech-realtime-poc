import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Region, InstancePrincipalsAuthenticationDetailsProviderBuilder, developerToolConfiguration } from 'oci-common';
import { generateKeyPairSync } from 'node:crypto';
import { AIServiceSpeechClient } from 'oci-aispeech';
import { createIssuer, InstanceIdentityError } from '../src/server/auth.ts';

type Dependencies = NonNullable<Parameters<typeof createIssuer>[1]>;
type Provider = Awaited<ReturnType<Dependencies['buildProvider']>>;
const config = { region: 'sa-bogota-1' as const, compartmentId: 'ocid1.compartment.oc1..synthetic' };
const provider = (region = 'sa-bogota-1') => ({ getRegion: () => Region.fromRegionId(region) }) as Provider;
const token = { token: 'synthetic-not-a-jwt', sessionId: 'synthetic-session', compartmentId: config.compartmentId };
const response = { opcRequestId: 'synthetic-request', etag: 'synthetic-etag', realtimeSessionToken: token };

test('production boundary uses only the instance builder, lazily, and reuses its client', async t => {
  // Ephemeral key models the SDK's internal instance key; never registered or written.
  const key = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const instance = { ...provider(), getPassphrase: () => null, getPrivateKey: () => key };
  t.mock.method(developerToolConfiguration, 'isServiceEnabled', () => true);
  const built = t.mock.method(InstancePrincipalsAuthenticationDetailsProviderBuilder.prototype, 'build', async () => instance);
  const called = t.mock.method(AIServiceSpeechClient.prototype, 'createRealtimeSessionToken', async () => response);
  const issue = createIssuer(config);
  assert.equal(built.mock.callCount(), 0);
  assert.equal(called.mock.callCount(), 0);
  assert.deepEqual(await issue(), token);
  assert.deepEqual(await issue(), token);
  assert.equal(built.mock.callCount(), 1);
  assert.equal(called.mock.callCount(), 2);
  assert.equal((called.mock.calls[0].this as AIServiceSpeechClient).endpoint, 'https://speech.aiservice.sa-bogota-1.oci.oraclecloud.com/20220101');
  assert.equal(called.mock.calls[0].arguments[0]!.createRealtimeSessionTokenDetails.compartmentId, config.compartmentId);
});

test('missing instance identity is sanitized, never falls back, and can recover on the next attempt', async () => {
  let builds = 0, clients = 0;
  const issue = createIssuer(config, {
    async buildProvider() { if (++builds === 1) throw new Error('synthetic-sensitive-detail'); return provider(); },
    makeClient() { clients++; return { createRealtimeSessionToken: async () => response }; },
  });
  await assert.rejects(issue(), e => e instanceof InstanceIdentityError && !e.message.includes('synthetic-sensitive-detail'));
  assert.equal(clients, 0);
  assert.deepEqual(await issue(), token);
  assert.equal(builds, 2); assert.equal(clients, 1);
});

test('wrong Compute region prevents a Speech call', async () => {
  let clients = 0;
  const issue = createIssuer(config, {
    buildProvider: async () => provider('us-ashburn-1'),
    makeClient() { clients++; throw new Error('Must not create client'); },
  });
  await assert.rejects(issue(), /instancia debe estar en sa-bogota-1/);
  assert.equal(clients, 0);
});

test('concurrent requests share identity initialization but receive separate session tokens', async () => {
  let builds = 0, sessions = 0;
  const issue = createIssuer(config, {
    async buildProvider() { builds++; await new Promise(resolve => setImmediate(resolve)); return provider(); },
    makeClient: () => ({ async createRealtimeSessionToken() {
      return { ...response, realtimeSessionToken: { ...token, sessionId: `synthetic-${++sessions}` } };
    } }),
  });
  const result = await Promise.all([issue(), issue()]);
  assert.equal(builds, 1); assert.equal(sessions, 2);
  assert.notEqual(result[0].sessionId, result[1].sessionId);
});

test('missing or mismatched Speech response is rejected instead of returned to the browser', async () => {
  for (const value of [{ ...token, token: '' }, { ...token, sessionId: '' }, { ...token, compartmentId: 'synthetic-other' }]) {
    const issue = createIssuer(config, {
      buildProvider: async () => provider(),
      makeClient: () => ({ createRealtimeSessionToken: async () => ({ ...response, realtimeSessionToken: value }) }),
    });
    await assert.rejects(issue(), /Respuesta de sesión inválida/);
  }
});
