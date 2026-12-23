# Seguridad

## Alcance

Esta PoC ejecuta el backend en OCI Compute con Instance Principal, escuchando solo en `127.0.0.1`. Los participantes acceden mediante túnel SSH autorizado. No incorpora SSO ni se ofrece como aplicación pública o apta para producción. No hay mantenimiento de seguridad comprometido para versiones antiguas.

## Reportar una vulnerabilidad

En el repositorio público, utiliza **Security → Report a vulnerability** si el mantenedor ha habilitado los reportes privados. El estado efectivo de ese canal aún no se ha comprobado. Si no aparece, solicita un canal privado mediante un mensaje sin detalles sensibles. No publiques una explotación, credenciales o datos personales. [Guía de reportes privados](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-for-a-repository).

Incluye revisión, entorno, pasos mínimos con datos sintéticos e impacto. No pruebes contra tenants ajenos. No se promete plazo de respuesta sin acuerdo del mantenedor.

## Identidad y datos

No se necesitan API keys personales ni config OCI. El SDK usa la identidad temporal de la instancia, limitada por IAM. Las personas con acceso a esa máquina pueden aprovechar sus permisos: restringir SSH y revisar el grupo dinámico. No publicar `.env`, claves SSH, tokens, firmas, cabeceras de autenticación ni OCID/IP reales del despliegue.

Tampoco publicar audio, relatos, transcripciones, capturas de consola o red y logs. La app no guarda automáticamente audio ni texto; su visor contiene lo dictado. Al generar un resumen, el backend envía el texto final a OCI Generative AI y el panel indica el proveedor que lo procesa. En esta PoC se usan relatos ficticios. Los tokens temporales siguen siendo sensibles. No activar trazas detalladas del SDK ni imprimir respuestas del endpoint de sesión.

## Prevención y respuesta

Las exclusiones no protegen contenido ya versionado, historial ni ZIP manuales. Revisar archivos e índice, usar el paquete por lista permitida y ejecutar escaneo dedicado. Seguir [revisión del repositorio público](docs/11_revision_publicacion_segura.md), incluidas las comprobaciones del administrador de GitHub.

Si se expone una credencial, el propietario debe revocarla o rotarla primero. Retirar una línea o volver privado el repositorio no elimina clones. Cualquier limpieza de historial o force push requiere coordinación específica. [Datos sensibles en GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Límites de ejecución

No abrir el puerto HTTP al público ni utilizar túneles de publicación pública. Se permite el túnel SSH local descrito en la guía. No introducir secretos OCI en Actions, usar runners conectados al tenant para PR, desactivar TLS ni relajar Host/Origin. Las pruebas automatizadas son sintéticas; las conexiones reales desde Compute se acuerdan y registran por separado.
