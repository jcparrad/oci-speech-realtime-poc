import type { HttpClient } from 'oci-common';

const ociCodes = new Set([
  'NotAuthenticated', 'NotAuthorized', 'NotAuthorizedOrNotFound', 'NotFound', 'NamespaceNotFound',
  'InvalidParameter', 'InvalidRequest', 'CannotParseRequest', 'MissingParameter',
  'ModelNotFound', 'ModelNotAvailable', 'UnsupportedModel', 'TooManyRequests', 'LimitExceeded',
  'QuotaExceeded', 'ServiceUnavailable', 'InternalServerError', 'ExternalServerIncorrectState',
  'BadGateway', 'GatewayTimeout', 'RequestTimeout',
]);
const networkCodes = new Set([
  'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH',
  'ENETUNREACH', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_SOCKET',
  'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'SELF_SIGNED_CERT_IN_CHAIN',
]);
const requestIdPart = '[a-f0-9]{16,64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const requestIdPattern = new RegExp(`^(?:${requestIdPart})(?:/(?:${requestIdPart})){0,3}$`, 'i');

function allowed(value: unknown, choices: Set<string>) {
  return typeof value === 'string' && choices.has(value) ? value : undefined;
}

function requestId(value: unknown) {
  return typeof value === 'string' && requestIdPattern.test(value) ? value : undefined;
}

function fields(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

export function summaryErrorMetadata(error: unknown) {
  const info = fields(error);
  return {
    httpStatus: typeof info.statusCode === 'number' && Number.isInteger(info.statusCode) &&
      info.statusCode >= 400 && info.statusCode <= 599 ? info.statusCode : undefined,
    ociCode: allowed(info.serviceCode, ociCodes),
    opcRequestId: requestId(info.opcRequestId),
    networkCode: allowed(info.code, networkCodes) ?? allowed(fields(info.cause).code, networkCodes),
  };
}

export function summaryErrorMessage(metadata: ReturnType<typeof summaryErrorMetadata>) {
  const { httpStatus, networkCode } = metadata;
  switch (httpStatus) {
    case 400: case 422:
      return 'OCI rechazó los parámetros de la solicitud de resumen.';
    case 401: case 403:
      return 'OCI rechazó el acceso al modelo. Revisa la identidad de la instancia y el permiso IAM para Chat.';
    case 404:
      return 'OCI no autorizó la solicitud o no encontró el recurso. Revisa el permiso para Chat, el compartimento y la disponibilidad del modelo en la región.';
    case 429:
      return 'OCI alcanzó la cuota o el límite temporal. Reintenta más tarde.';
    case 500: case 502: case 503: case 504:
      return 'OCI no pudo completar la inferencia en este momento. Puedes reintentar.';
    default:
      return networkCode ? 'El servidor perdió la comunicación con OCI Generative AI. Revisa la conectividad de la VM.'
        : 'No se pudo completar la solicitud a OCI Generative AI.';
  }
}

// The SDK retry layer logs service errors. Redact unsuccessful bodies before handing them back to it.
export function summaryHttpClient(client: HttpClient): HttpClient {
  return {
    async send(...args) {
      const response = await client.send(...args);
      if (response.ok) return response;
      const details: unknown = await response.json().catch(() => undefined);
      const code = allowed(fields(details).code, ociCodes) ?? 'UnrecognizedServiceError';
      const id = requestId(response.headers.get('opc-request-id'));
      const headers = new Headers({ 'content-type': 'application/json' });
      if (id) headers.set('opc-request-id', id);
      return new Response(JSON.stringify({ code, message: 'OCI Generative AI rechazó la solicitud.' }),
        { status: response.status >= 400 ? response.status : 502, headers });
    },
  };
}
