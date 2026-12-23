import { InstancePrincipalsAuthenticationDetailsProviderBuilder, NoRetryConfigurationDetails,
  type AuthenticationDetailsProvider, type Region } from 'oci-common';
import { AIServiceSpeechClient } from 'oci-aispeech';
import type { InstanceConfig } from './config.ts';
import type { SessionToken } from '../shared/settings.ts';

export class InstanceIdentityError extends Error {}
type Provider = AuthenticationDetailsProvider & { getRegion(): Region };
type SpeechClient = Pick<AIServiceSpeechClient, 'createRealtimeSessionToken'>;
interface Dependencies<Client extends SpeechClient> {
  buildProvider: () => Promise<Provider>;
  makeClient: (provider: Provider) => Client;
}
const instanceOnly: Dependencies<AIServiceSpeechClient> = {
  buildProvider: () => new InstancePrincipalsAuthenticationDetailsProviderBuilder().build(),
  makeClient(provider) {
    const client = new AIServiceSpeechClient({ authenticationDetailsProvider: provider });
    client.endpoint = 'https://speech.aiservice.sa-bogota-1.oci.oraclecloud.com';
    return client;
  },
};

export function instanceProvider(config: InstanceConfig, buildProvider = instanceOnly.buildProvider) {
  let pending: Promise<Provider> | undefined;
  return () => pending ??= (async () => {
    try {
      const provider = await buildProvider();
      if (provider.getRegion().regionId !== config.region) {
        throw new InstanceIdentityError('La instancia debe estar en sa-bogota-1 para esta PoC.');
      }
      return provider;
    } catch (error) {
      if (error instanceof InstanceIdentityError) throw error;
      throw new InstanceIdentityError('No se obtuvo identidad de instancia. Ejecuta el backend en OCI Compute y revisa metadata, red y reloj.');
    }
  })().catch(error => { pending = undefined; throw error; });
}

export function speechClientFactory(config: InstanceConfig, provider = instanceProvider(config)): () => Promise<AIServiceSpeechClient> {
  return lazyClient(provider, instanceOnly.makeClient);
}

function lazyClient<Client extends SpeechClient>(provider: () => Promise<Provider>, makeClient: (provider: Provider) => Client) {
  let pending: Promise<Client> | undefined;
  return () => pending ??= provider().then(makeClient).catch(error => {
    pending = undefined;
    if (error instanceof InstanceIdentityError) throw error;
    throw new InstanceIdentityError('No se pudo preparar el cliente de Speech con la identidad de instancia.');
  });
}

// Dependencies are replaced only by unit tests; there is no simulated app mode.
export function createIssuer(config: InstanceConfig, dependencies?: Dependencies<SpeechClient>) {
  return sessionIssuer(config, dependencies ? lazyClient(instanceProvider(config, dependencies.buildProvider), dependencies.makeClient) : speechClientFactory(config));
}

export function sessionIssuer(config: InstanceConfig, client: () => Promise<SpeechClient>): () => Promise<SessionToken> {
  return async () => {
    const response = await (await client()).createRealtimeSessionToken({
      createRealtimeSessionTokenDetails: { compartmentId: config.compartmentId },
      retryConfiguration: NoRetryConfigurationDetails,
    });
    const value = response.realtimeSessionToken;
    if (!value?.token || !value.sessionId || value.compartmentId !== config.compartmentId) {
      throw new Error('Respuesta de sesión inválida.');
    }
    return { token: value.token, sessionId: value.sessionId, compartmentId: value.compartmentId };
  };
}
