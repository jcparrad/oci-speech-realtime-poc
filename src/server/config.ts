import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve } from 'node:path';

export class ConfigError extends Error {}
export interface InstanceConfig { compartmentId: string; region: 'sa-bogota-1'; customizationId?: string }

export function isCustomizationReference(value: unknown): value is string {
  return typeof value === 'string' && /^ocid1\.[a-z][a-z0-9]*\.oc1\.[a-z0-9-]*\.[a-z0-9]{8,}$/.test(value);
}

// Deliberately does not merge process.env or discover an OCI config/profile.
export function parseConfig(text: string): InstanceConfig {
  const values = new Map<string, string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || !['OCI_REGION', 'OCI_COMPARTMENT_ID', 'OCI_SPEECH_CUSTOMIZATION_ID'].includes(match[1]) || values.has(match[1])) {
      throw new ConfigError('.env admite OCI_REGION, OCI_COMPARTMENT_ID y OCI_SPEECH_CUSTOMIZATION_ID opcional, sin duplicados.');
    }
    values.set(match[1], match[2]);
  }
  if (values.get('OCI_REGION') !== 'sa-bogota-1') {
    throw new ConfigError('OCI_REGION debe ser sa-bogota-1.');
  }
  const compartmentId = values.get('OCI_COMPARTMENT_ID');
  if (!compartmentId || !/^ocid1\.compartment\.oc1\.\.[a-z0-9]{8,}$/.test(compartmentId)) {
    throw new ConfigError('OCI_COMPARTMENT_ID debe contener un OCID de compartimento válido, sin comillas ni placeholders.');
  }
  const customizationId = values.get('OCI_SPEECH_CUSTOMIZATION_ID');
  if (customizationId && !isCustomizationReference(customizationId)) {
    throw new ConfigError('OCI_SPEECH_CUSTOMIZATION_ID debe contener un OCID sin comillas ni marcadores.');
  }
  return { region: 'sa-bogota-1', compartmentId, ...(customizationId ? { customizationId } : {}) };
}

export async function loadConfig(appRoot: string): Promise<InstanceConfig> {
  const file = await open(resolve(appRoot, '.env'), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
    .catch(() => { throw new ConfigError('No se pudo abrir .env. Sigue la guía de configuración de Instance Principal.'); });
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > 4096 || (process.platform !== 'win32' && (info.mode & 0o077))) {
      throw new ConfigError('.env debe ser un archivo pequeño con permisos 600 en Linux/macOS.');
    }
    return parseConfig(await file.readFile('utf8'));
  } catch (error) {
    if (error instanceof ConfigError) throw error;
    throw new ConfigError('No se pudo leer .env. Revisa el archivo y sus permisos.');
  } finally { await file.close(); }
}
