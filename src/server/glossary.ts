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

function validationDetail(message: string, terms: string[]) {
  // Inspect only the first line of the service validation message, never the SDK error or response object.
  let detail = message.split(/[\r\n\u2028\u2029]/u, 1)[0].normalize('NFC');
  detail = detail.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim();
  // Detailed payloads or authentication metadata are unsuitable for the browser and the state file.
  if (!detail || /[{}]|\b(?:authorization|bearer|token|password|secret|credentials?|passphrase|private[ -]?key)\b/i.test(detail)) return '';
  detail = detail.replace(/\b(?:ocid1\.[a-z0-9._-]+|https?:\/\/[^\s]+|[A-Za-z0-9_=-]{32,})/gi, '[omitido]');
  for (const term of [...terms].sort((a, b) => b.length - a.length)) {
    const literal = term.replace(/[.*+?^$${}()|[\]\\]/g, '\\$&');
    detail = detail.replace(new RegExp(`(?<![\\p{L}\\p{N}])${literal}(?![\\p{L}\\p{N}])`, 'giu'), '[término omitido]');
  }
  const shortened = detail.length > 260 ? `${detail.slice(0, 260).trimEnd()}…` : detail;
  return shortened ? `Detalle de OCI — ${shortened}` : '';
}

function cloudDiagnostic(error: unknown, terms?: string[]) {
  if (!error || typeof error !== 'object') return '';
  const details = 'message' in error && typeof error.message === 'string' ? error.message : '';
  const fields = [
    [/display.?name/i, 'el nombre del glosario'],
    [/reference.?examples?/i, 'los ejemplos de contexto'],
    [/entity.?type/i, 'el tipo de entidad'],
    [/entity.?value|entity.?list|training.?dataset/i, 'la lista de términos'],
    [/language.?code|model.?details|model.?domain|\bdomain\b/i, 'el idioma o el dominio del modelo'],
  ] as const;
  const field = fields.find(([pattern]) => pattern.test(details))?.[1];
  const code = 'serviceCode' in error && typeof error.serviceCode === 'string' && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(error.serviceCode)
    ? error.serviceCode : '';
  const http = statusCode(error);
  const requestId = 'opcRequestId' in error && typeof error.opcRequestId === 'string' &&
    /^[A-Za-z0-9/_:-]{8,200}$/.test(error.opcRequestId) ? error.opcRequestId : '';
  return [
    field ? `OCI menciona ${field}.` : '',
    http >= 400 && http <= 599 ? `HTTP ${http}${code ? ` (${code})` : ''}.` : '',
    terms && (http === 400 || http === 422) ? validationDetail(details, terms) : '',
    requestId ? `Referencia OCI ${requestId}.` : '',
  ].filter(Boolean).map(item => ` ${item}`).join('');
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

  async function apply(resource: models.Customization, pending: Publication, opcRequestId: string) {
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
        return save({ ...state, pending: undefined,
          failure: 'La personalización no quedó disponible en OCI.' + cloudDiagnostic({ message: resource.lifecycleDetails, opcRequestId }) });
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
        checkMessage = cloudFailure(error, true) + cloudDiagnostic(error);
        return view();
      }
      checkMessage = undefined;
      await apply(response.customization, pending, response.opcRequestId);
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
            displayName: `glosario-demo-speech-${pending.retryToken}`,
            modelDetails: { domain: models.CustomizationModelDetails.Domain.Generic, languageCode: settings.languageCode },
            trainingDataset: {
              datasetType: 'ENTITY_LIST',
              referenceExamples: [
                'En el relato se mencionó <TERMINOFISCALIA>.',
                'La persona se refirió a <TERMINOFISCALIA>.',
              ],
              entityList: [{ entityType: 'terminofiscalia', entities: terms.map(entityValue => ({ entityValue })) }],
            },
          },
        });
      } catch (error) {
        const status = statusCode(error);
        const rejected = error instanceof InstanceIdentityError || [400, 401, 403, 404, 422].includes(status);
        const failure = ([400, 422].includes(status) ? 'OCI rechazó la lista o los parámetros del glosario.' :
          cloudFailure(error, false)) + cloudDiagnostic(error, terms);
        await save({ ...state, pending: rejected ? undefined : pending, failure });
        return { ...view(), status: state.pending ? 'retry' : 'failed' };
      }
      await apply(response.customization, pending, response.opcRequestId);
      return { ...view(), status: state.pending && !state.pending.id ? 'retry' : view().status };
    } finally { busy = false; }
  }

  return { view, refresh, publish };
}

export type Glossary = Awaited<ReturnType<typeof openGlossary>>;
