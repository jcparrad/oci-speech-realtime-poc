import { InstancePrincipalsAuthenticationDetailsProviderBuilder, NoRetryConfigurationDetails,
  type AuthenticationDetailsProvider, type Region } from 'oci-common';
import { AIServiceSpeechClient } from 'oci-aispeech';
import type { InstanceConfig } from './config.ts';
import type { SessionToken } from '../shared/settings.ts';

export class InstanceIdentityError extends Error {}
type Provider = AuthenticationDetailsProvider & { getRegion(): Region };
type SpeechClient = Pick<AIServiceSpeechClient, 'createRealtimeSessionToken'>;
interface Dependencies {
  buildProvider: () => Promise<Provider>;
  makeClient: (provider: Provider) => SpeechClient;
}
const instanceOnly: Dependencies = {
  buildProvider: () => new InstancePrincipalsAuthenticationDetailsProviderBuilder().build(),
  makeClient(provider) {
    const client = new AIServiceSpeechClient({ authenticationDetailsProvider: provider });
    client.endpoint = 'https://speech.aiservice.sa-bogota-1.oci.oraclecloud.com';
    return client;
  },
};

// Dependencies are replaced only by unit tests; there is no simulated app mode.
export function createIssuer(config: InstanceConfig, dependencies: Dependencies = instanceOnly): () => Promise<SessionToken> {
  let pending: Promise<SpeechClient> | undefined;
  const client = () => {
    if (!pending) {
      pending = (async () => {
        try {
          const provider = await dependencies.buildProvider();
          if (provider.getRegion().regionId !== config.region) {
            throw new InstanceIdentityError('La instancia debe estar en sa-bogota-1 para esta PoC.');
          }
          return dependencies.makeClient(provider);
        } catch (error) {
          if (error instanceof InstanceIdentityError) throw error;
          throw new InstanceIdentityError('No se obtuvo identidad de instancia. Ejecuta el backend en OCI Compute y revisa metadata, red y reloj.');
        }
      })().catch(error => { pending = undefined; throw error; });
    }
    return pending;
  };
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
