import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { models, type AIServiceSpeechClient } from 'oci-aispeech';
import { NoRetryConfigurationDetails } from 'oci-common';
import { glossaryInputLimits, settings, type GlossaryView } from '../shared/settings.ts';
import { InstanceIdentityError } from './auth.ts';
import { isCustomizationReference, type InstanceConfig } from './config.ts';

type Client = Pick<AIServiceSpeechClient, 'createCustomization' | 'getCustomization'>;
type Revision = { id: string; terms: string[] };
type Publication = { id?: string; terms: string[]; retryToken: string; startedAt: number };
type State = { compartmentId: string; active?: Revision; pending?: Publication; failure?: string };

export class GlossaryRequestError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function glossaryTerms(value: unknown): string[] {
  if (typeof value !== 'string' || value.length > glossaryInputLimits.textLength) {
    throw new GlossaryRequestError('La lista de términos supera el límite de la demo o tiene un formato inválido.');
  }
  const terms = new Map<string, string>();
  for (const line of value.split(/\r\n?|\n/)) {
    const term = line.trim().normalize('NFC');
    if (!term) continue;
    if (term.length > glossaryInputLimits.termLength || /[\u0000-\u001f\u007f]/u.test(term)) {
      throw new GlossaryRequestError(`Cada término debe tener como máximo ${glossaryInputLimits.termLength} caracteres de texto.`);
    }
    const key = term.toLocaleLowerCase('es');
    if (!terms.has(key)) terms.set(key, term);
  }
  if (!terms.size || terms.size > glossaryInputLimits.terms) {
    throw new GlossaryRequestError(`Escribe de 1 a ${glossaryInputLimits.terms} términos distintos, uno por línea.`);
  }
  return [...terms.values()];
}

function validTerms(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(term => typeof term === 'string' && !/[\r\n]/.test(term)) &&
    JSON.stringify(glossaryTerms(value.join('\n'))) === JSON.stringify(value);
}

async function readState(path: string, compartmentId: string): Promise<State> {
  const file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  if (!file) return { compartmentId };
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > 128 * 1024 || (process.platform !== 'win32' && (info.mode & 0o077))) {
      throw new Error('Estado privado inválido.');
    }
    const state = JSON.parse(await file.readFile('utf8')) as State;
    if (!state || state.compartmentId !== compartmentId ||
      (state.active !== undefined && (!state.active || !isCustomizationReference(state.active.id) || !validTerms(state.active.terms))) ||
      (state.pending !== undefined && (!state.pending || !validTerms(state.pending.terms) ||
        !/^[a-f0-9-]{36}$/.test(state.pending.retryToken) || !Number.isFinite(state.pending.startedAt) ||
        (state.pending.id !== undefined && !isCustomizationReference(state.pending.id)))) ||
      (state.failure !== undefined && typeof state.failure !== 'string')) {
      throw new Error('Estado privado inválido.');
    }
    return state;
  } finally { await file.close(); }
}

function statusCode(error: unknown) {
  return error && typeof error === 'object' && 'statusCode' in error ? Number(error.statusCode) : 0;
}

function cloudFailure(error: unknown, checking: boolean) {
  if (error instanceof InstanceIdentityError) return 'No está disponible la identidad de instancia para el glosario.';
  if ([401, 403, 404].includes(statusCode(error))) {
    return 'OCI no autorizó la operación o no encontró el recurso. Revisa los permisos de Speech en el compartimento.';
  }
  return checking ? 'No se pudo consultar el estado en OCI. Puedes volver a consultar.' :
    'No se pudo confirmar la publicación en OCI. Reintenta con la misma lista.';
}

export async function openGlossary(config: InstanceConfig, path: string, client: () => Promise<Client>, now = Date.now) {
  let state = await readState(path, config.compartmentId);
  let busy = false;
  let nextCheck = 0;
  let checkMessage: string | undefined;

  async function save(next: State) {
    await mkdir(dirname(path), { mode: 0o700, recursive: true });
    const temporary = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify(next), { mode: 0o600, flag: 'wx' });
      await rename(temporary, path);
    } catch (error) {
      await unlink(temporary).catch(() => {});
      throw error;
    }
    state = next;
  }

  function view(): GlossaryView {
    const customizationId = state.active?.id ?? config.customizationId;
    const status = state.pending ? (state.pending.id || busy ? 'publishing' : 'retry') :
      state.failure ? 'failed' : customizationId ? 'active' : 'unconfigured';
    return {
      customizationId, status, terms: state.pending?.terms ?? state.active?.terms ?? [],
      message: checkMessage ?? state.failure,
    };
  }

  async function apply(resource: models.Customization, pending: Publication) {
    if (!resource || !isCustomizationReference(resource.id) || resource.compartmentId !== config.compartmentId ||
        (pending.id && resource.id !== pending.id)) {
      return save({ ...state, failure: 'OCI devolvió una referencia de glosario inesperada.' });
    }
    switch (resource.lifecycleState) {
      case 'ACTIVE':
        return save({ compartmentId: config.compartmentId, active: { id: resource.id, terms: pending.terms } });
      case 'FAILED':
      case 'DELETING':
      case 'DELETED':
        return save({ ...state, pending: undefined, failure: 'La personalización no quedó disponible en OCI.' });
      default:
        return save({ ...state, pending: { ...pending, id: resource.id }, failure: undefined });
    }
  }

  async function refresh(): Promise<GlossaryView> {
    const pending = state.pending;
    if (busy || !pending?.id || now() < nextCheck) return view();
    busy = true;
    nextCheck = now() + 3000;
    try {
      let response;
      try {
        response = await (await client()).getCustomization({ customizationId: pending.id, retryConfiguration: NoRetryConfigurationDetails });
      } catch (error) {
        checkMessage = cloudFailure(error, true);
        return view();
      }
      checkMessage = undefined;
      await apply(response.customization, pending);
      return view();
    } finally { busy = false; }
  }

  async function publish(input: unknown): Promise<GlossaryView> {
    const terms = glossaryTerms(input);
    if (busy || state.pending?.id) throw new GlossaryRequestError('Hay una publicación en curso.', 409);
    if (state.pending && JSON.stringify(terms) !== JSON.stringify(state.pending.terms)) {
      throw new GlossaryRequestError('Reintenta la publicación pendiente con la misma lista.', 409);
    }
    if (!state.pending && !state.failure && JSON.stringify(terms) === JSON.stringify(state.active?.terms)) return view();

    busy = true;
    try {
      checkMessage = undefined;
      const pending = state.pending ?? { terms, retryToken: randomUUID(), startedAt: now() };
      if (now() - pending.startedAt >= 24 * 60 * 60 * 1000) {
        await save({ ...state, pending: undefined, failure: 'Venció el plazo de reintento. Revisa en OCI si se creó la revisión antes de publicar de nuevo.' });
        return view();
      }
      await save({ ...state, pending, failure: undefined });
      let response;
      try {
        response = await (await client()).createCustomization({
          opcRetryToken: pending.retryToken,
          retryConfiguration: NoRetryConfigurationDetails,
          createCustomizationDetails: {
            compartmentId: config.compartmentId,
            displayName: 'Glosario demo Speech',
            modelDetails: { domain: models.CustomizationModelDetails.Domain.Generic, languageCode: settings.languageCode },
            trainingDataset: {
              datasetType: 'ENTITY_LIST',
              entityList: [{ entityType: 'termino_fiscalia', entities: terms.map(entityValue => ({ entityValue })) }],
            },
          },
        });
      } catch (error) {
        const status = statusCode(error);
        const rejected = error instanceof InstanceIdentityError || [400, 401, 403, 404, 422].includes(status);
        const failure = [400, 422].includes(status) ? 'OCI rechazó la lista o los parámetros del glosario.' : cloudFailure(error, false);
        await save({ ...state, pending: rejected ? undefined : pending, failure });
        return { ...view(), status: state.pending ? 'retry' : 'failed' };
      }
      await apply(response.customization, pending);
      return { ...view(), status: state.pending && !state.pending.id ? 'retry' : view().status };
    } finally { busy = false; }
  }

  return { view, refresh, publish };
}

export type Glossary = Awaited<ReturnType<typeof openGlossary>>;
