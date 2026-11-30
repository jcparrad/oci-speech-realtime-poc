import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve } from 'node:path';

export class ConfigError extends Error {}
export interface InstanceConfig { compartmentId: string; region: 'sa-bogota-1' }

// Deliberately does not merge process.env or discover an OCI config/profile.
export function parseConfig(text: string): InstanceConfig {
  const values = new Map<string, string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match || !['OCI_REGION', 'OCI_COMPARTMENT_ID'].includes(match[1]) || values.has(match[1])) {
      throw new ConfigError('.env admite solo OCI_REGION y OCI_COMPARTMENT_ID, sin duplicados. Retira la configuración de API key de esta copia.');
    }
    values.set(match[1], match[2]);
  }
  if (values.size !== 2 || values.get('OCI_REGION') !== 'sa-bogota-1') {
    throw new ConfigError('Completa los dos campos de .env.example; OCI_REGION debe ser sa-bogota-1.');
  }
  const compartmentId = values.get('OCI_COMPARTMENT_ID')!;
  if (!/^ocid1\.compartment\.oc1\.\.[a-z0-9]{8,}$/.test(compartmentId) || /REEMPLAZAR|[<>]/i.test(compartmentId)) {
    throw new ConfigError('OCI_COMPARTMENT_ID debe contener un OCID de compartimento válido, sin comillas ni placeholders.');
  }
  return { region: 'sa-bogota-1', compartmentId };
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
