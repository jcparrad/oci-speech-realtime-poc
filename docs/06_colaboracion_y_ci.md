# Colaboración y CI

## Validación automatizada

El workflow [ci.yml](../.github/workflows/ci.yml) se ejecuta con push, pull request o activación manual en el repositorio público. Usa un runner efímero de GitHub, Ubuntu 24.04 y Node 24. Instala mediante lockfile, comprueba tipos, compila, ejecuta pruebas sintéticas y comprueba que el empaquetador puede generar su entrega por lista explícita.

El CI del merge de Instance Principal a `main`, revisión `c0468e1`, terminó correctamente el 30 de noviembre de 2026. Cada cambio posterior necesita sus propias comprobaciones. La instalación, las pruebas reales en Compute y el dictado confirmado por el participante están registrados en la evidencia de validación. [Ejecución del merge](https://github.com/jcparrad/oci-speech-realtime-poc/actions/runs/46506713233), [evidencia](04_fuentes_y_validacion.md).

## Revisión de contenido público

El job `Public content / no OCI` ejecuta `scripts/revisar_publicacion.py --history` sobre archivos permitidos e historial disponible, con checkout completo y permisos de lectura. Es una guarda heurística para rutas privadas y patrones; no es Gitleaks ni sustituye el escaneo local dedicado y la revisión de datos del cliente. No sube informes ni artefactos. El hook local opcional se describe en [Contribuir](../CONTRIBUTING.md).

## Permisos y dependencias del workflow

El token integrado de GitHub tiene solo `contents: read`; checkout no persiste credenciales. No se configuran secretos OCI, OIDC, despliegues, publicación de paquetes, artefactos de usuario ni runners propios. No se interpola texto de issues o PR en comandos de shell. Las contribuciones se validan con `pull_request`, sin ejecutar su código en contextos privilegiados.

Se fijaron acciones oficiales a SHA completos, contrastados con sus tags públicos el 24 de noviembre de 2026:

| Acción | Referencia |
| --- | --- |
| actions/checkout v7 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| actions/setup-node v7 | `949feb2413d6458794dcd2491c4babbbce0c15c1` |

Esta edición usa SHA explícitos. GitHub también documenta [workflow dependency lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles); si se adoptan después, deben generarse mediante la herramienta oficial, sin inventar o editar manualmente `actions.lock`. El bloqueo de acciones no fija la imagen del runner, la descarga de Node o todos los demás insumos de compilación.

No se usa caché de npm en este workflow. Se limita el tiempo de ejecución a 15 minutos y se cancelan ejecuciones anteriores del mismo grupo. El archivo [Dependabot](../.github/dependabot.yml) propone revisiones semanales de npm y Actions, sin fusionar cambios automáticamente. Revisar sus PR y repetir comprobaciones antes de aceptarlos.

## Controles del repositorio público por el mantenedor

Antes de cada publicación, revisar contenido e historial de la rama. En el repositorio ya público, activar reportes privados de vulnerabilidades y verificar destinatario; activar detección/protección de secretos según disponibilidad y revisar alertas de dependencias. No asumir que detectarán todos los formatos de credenciales OCI.

Configurar la rama principal para impedir force-push y eliminación, y exigir que pase `Node 24 / synthetic tests` cuando ese check exista en GitHub. Elegir revisiones compatibles con el número real de mantenedores; no exigir una aprobación que nadie pueda emitir. Limitar los permisos de Actions a lectura y no permitir que apruebe PR. Revisar y aprobar manualmente ejecuciones de contribuyentes externos según la configuración del repositorio.

Estas son actividades del propietario en GitHub, no cambios realizados por estos archivos. Push y PR se autorizan por separado después de validar el candidato.

## Fuentes primarias

- [Uso seguro de Actions](https://docs.github.com/en/actions/reference/security/secure-use).
- [actions/checkout](https://github.com/actions/checkout) y [actions/setup-node](https://github.com/actions/setup-node).
- [Configuración de Dependabot](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference).
- [Habilitar reportes privados](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository).

Referencias consultadas el 24 de noviembre de 2026. Verificar opciones disponibles al configurar el repositorio.
