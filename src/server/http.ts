import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { settings, type SessionToken } from '../shared/settings.ts';
import { InstanceIdentityError } from './auth.ts';
import { GlossaryRequestError, type Glossary } from './glossary.ts';

import { SummaryRequestError, type SummaryService } from './summary.ts';
import { summaryLimits } from '../shared/summary.ts';
import { summaryErrorMessage, summaryErrorMetadata } from './summary-diagnostics.ts';

type SummaryFailureLog = ReturnType<typeof summaryErrorMetadata> & {
  event: 'summary_failed';
  reference: string;
  region: string;
  modelId: string | undefined;
  elapsedMs: number;
  responseStatus: number;
};

interface Options {
  port: number; publicDir: string; issue: () => Promise<SessionToken>;
  now?: () => number;
  glossary?: Glossary;
  summary?: SummaryService;
  summaryTimeoutMs?: number;
  summaryLogger?: (entry: SummaryFailureLog) => void;
}

async function readBody(req: IncomingMessage, limit: number) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= limit) chunks.push(chunk);
  }
  return size > limit ? undefined : Buffer.concat(chunks).toString('utf8');
}
export function makeServer(options: Options) {
  let busy = false, lastIssue = -Infinity;
  let generating = false;
  const logSummary = options.summaryLogger ?? (entry => console.warn(JSON.stringify(entry)));
  const now = options.now ?? Date.now;
  const assets: Record<string, [string, string]> = {
    '/': ['index.html', 'text/html; charset=utf-8'],
    '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
    '/audio-worklet.js': ['audio-worklet.js', 'text/javascript; charset=utf-8'],
    '/style.css': ['style.css', 'text/css; charset=utf-8'],
  };
  const json = (res: ServerResponse, status: number, data: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data));
  };
  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'microphone=(self)');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; worker-src 'self'; connect-src 'self' wss://realtime.aiservice.sa-bogota-1.oci.oraclecloud.com; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    const host = req.headers.host;
    if (host !== `127.0.0.1:${options.port}` && host !== `localhost:${options.port}`) {
      json(res, 403, { error: 'Host local no permitido.' }); return;
    }
    if (req.headers['sec-fetch-site'] === 'cross-site') {
      json(res, 403, { error: 'Origen no permitido.' }); return;
    }
    const localWrite = req.headers.origin === `http://${host}` && req.headers['x-speech-poc'] === '1' &&
      req.headers['content-type'] === 'application/json';
    if (req.method === 'GET' && req.url === '/api/config') {
      json(res, 200, { mode: 'live', settings, glossary: options.glossary?.view(), summary: options.summary?.catalog }); return;
    }
    if (req.url === '/api/glossary' && options.glossary) {
      try {
        if (req.method === 'GET') {
          json(res, 200, await options.glossary.refresh()); return;
        }
        if (req.method !== 'POST') { json(res, 405, { error: 'Usa GET o POST.' }); return; }
        if (!localWrite) { json(res, 403, { error: 'Solicitud local no permitida.' }); return; }
        const body = await readBody(req, 32 * 1024);
        if (body === undefined) { json(res, 413, { error: 'Solicitud demasiado grande.' }); return; }
        const payload: unknown = JSON.parse(body);
        if (!payload || typeof payload !== 'object' || !('terms' in payload) || Object.keys(payload).length !== 1) {
          json(res, 400, { error: 'Envía una lista de términos para publicar.' }); return;
        }
        json(res, 200, await options.glossary.publish(payload.terms));
      } catch (error) {
        if (error instanceof SyntaxError) json(res, 400, { error: 'El cuerpo debe ser JSON válido.' });
        else if (error instanceof GlossaryRequestError) json(res, error.status, { error: error.message });
        else json(res, 503, { error: 'No se pudo guardar o consultar el glosario. Revisa el almacenamiento de la PoC.' });
      }
      return;
    }
    if (req.url === '/api/summary') {
      if (req.method !== 'POST') { json(res, 405, { error: 'Usa POST.' }); return; }
      if (!localWrite) { json(res, 403, { error: 'Solicitud local no permitida.' }); return; }
      if (!options.summary) { json(res, 503, { error: 'El resumen no está habilitado en esta instalación.' }); return; }
      const body = await readBody(req, summaryLimits.bodyBytes);
      if (body === undefined) { json(res, 413, { error: 'La declaración supera el tamaño permitido.' }); return; }
      let payload: unknown;
      try { payload = JSON.parse(body); } catch { json(res, 400, { error: 'El cuerpo debe ser JSON válido.' }); return; }
      if (!payload || typeof payload !== 'object' || Object.keys(payload).length !== 2 ||
        !('modelId' in payload) || typeof payload.modelId !== 'string' ||
        !('text' in payload) || typeof payload.text !== 'string' || !payload.text.trim()) {
        json(res, 400, { error: 'Selecciona un modelo y envía una declaración con texto final.' }); return;
      }
      if (payload.text.length > summaryLimits.textLength) {
        json(res, 413, { error: 'La declaración supera el límite de texto para resumir.' }); return;
      }
      if (generating) { json(res, 429, { error: 'Hay un resumen en curso. Intenta de nuevo en unos segundos.' }); return; }
      generating = true;
      const started = performance.now();
      const controller = new AbortController();
      const cancel = () => controller.abort();
      const timer = setTimeout(cancel, options.summaryTimeoutMs ?? summaryLimits.timeoutMs);
      res.once('close', cancel);
      try {
        const deadline = new Promise<never>((_, reject) => {
          controller.signal.addEventListener('abort', () =>
            reject(new SummaryRequestError(504, 'El modelo superó el tiempo de espera. Puedes reintentar.')), { once: true });
        });
        const generated = options.summary.generate(payload.modelId, payload.text.trim(), controller.signal);
        const summary = await Promise.race([generated, deadline]);
        if (!res.destroyed) json(res, 200, { modelId: payload.modelId, summary });
      } catch (error) {
        if (res.destroyed) return;
        if (error instanceof SummaryRequestError && error.status === 400) {
          json(res, error.status, { error: error.message }); return;
        }
        const metadata = summaryErrorMetadata(error);
        const localError = error instanceof SummaryRequestError || error instanceof InstanceIdentityError;
        const responseStatus = error instanceof SummaryRequestError ? error.status
          : error instanceof InstanceIdentityError ? 503 : metadata.httpStatus === 429 ? 429 : 502;
        const message = localError ? error.message : summaryErrorMessage(metadata);
        const reference = randomUUID();
        const requestedModel = payload.modelId;
        const modelId = options.summary.catalog.families.flatMap(family => family.models)
          .find(model => model.id === requestedModel && !model.unavailable)?.id;
        logSummary({ event: 'summary_failed', reference, region: options.summary.region, modelId,
          elapsedMs: Math.round(performance.now() - started), responseStatus, ...metadata });
        const details = metadata.httpStatus ? ` HTTP OCI ${metadata.httpStatus}${metadata.ociCode ? ` (${metadata.ociCode})` : ''}.` : '';
        json(res, responseStatus, { error: message + details, reference });
      } finally {
        clearTimeout(timer);
        res.off('close', cancel);
        generating = false;
      }
      return;
    }
    if (req.url === '/api/speech/session') {
      if (req.method !== 'POST') { json(res, 405, { error: 'Usa POST.' }); return; }
      if (!localWrite) {
        json(res, 403, { error: 'Solicitud local no permitida.' }); return;
      }
      const body = await readBody(req, 128);
      if (body === undefined) { json(res, 413, { error: 'Solicitud demasiado grande.' }); return; }
      if (body.trim() !== '{}') { json(res, 400, { error: 'El cuerpo debe ser {}.' }); return; }
      if (busy || now() - lastIssue < 5000) { json(res, 429, { error: 'Espera cinco segundos antes de otra sesión.' }); return; }
      busy = true; lastIssue = now();
      try {
        json(res, 200, await options.issue());
      } catch (error) {
        if (error instanceof InstanceIdentityError) {
          json(res, 503, { error: error.message }); return;
        }
        // Never serialize SDK errors, response objects, authorization headers or tokens.
        const code = error && typeof error === 'object' && 'statusCode' in error ? Number(error.statusCode) : 0;
        json(res, 502, { error: code === 401 || code === 403
          ? `OCI rechazó la autorización (${code}). Revisa grupo dinámico, política y compartimento.`
          : 'No se pudo obtener el token de OCI. Revisa acceso, región y conectividad.' });
      } finally { busy = false; }
      return;
    }
    const asset = req.url ? assets[req.url] : undefined;
    if (req.method !== 'GET' || !asset) { json(res, 404, { error: 'Ruta no disponible.' }); return; }
    try {
      const data = await readFile(join(options.publicDir, asset[0]));
      res.writeHead(200, { 'Content-Type': asset[1] }); res.end(data);
    } catch { json(res, 503, { error: 'Falta compilar la interfaz: ejecuta npm run build.' }); }
  };
  const server = createServer((req, res) => {
    handle(req, res).catch(() => { if (!res.headersSent) json(res, 400, { error: 'Solicitud inválida.' }); else res.end(); });
  });
  server.requestTimeout = 20000;
  server.headersTimeout = 10000;
  return server;
}
