# PoC de OCI Speech realtime con Instance Principal

Dictado con resultados parciales, finales y puntuación automática, usando Oracle ASR en Bogotá. **El backend de esta rama se ejecuta exclusivamente en OCI Compute con Instance Principal.** No usa API keys personales ni incorpora SSO.

## Uso demostrativo y producción

Este repositorio es una prueba de concepto destinada principalmente a demostraciones, aprendizaje y evaluación técnica de OCI Speech con Instance Principal. El software se proporciona tal cual, conforme a la [licencia MIT](LICENSE). No se garantiza su idoneidad para producción, disponibilidad, precisión de transcripción, rendimiento ni escalabilidad.

Antes de adoptarlo en producción, evalúa y adapta la solución a tus requisitos de seguridad, privacidad, operación y continuidad. Las pruebas registradas describen el entorno y el alcance observados. Consulta el [alcance de la PoC](00_alcance_y_decisiones.md) y la [evidencia de validación](docs/04_fuentes_y_validacion.md).

## Cómo funciona

El navegador abre la interfaz mediante un túnel SSH al backend en Compute. Al iniciar el dictado, el backend obtiene un token temporal de Speech con la identidad de la instancia. El navegador envía el audio directamente a OCI por WSS y recibe texto. La app no guarda automáticamente audio ni transcripción.

- [Endpoint, sesiones y token, con diagramas](docs/08_endpoint_sesiones_y_token.md).
- [Diseño de Instance Principal](docs/09_diseno_instance_principal.md).
- [Preparación guiada de Compute, red, grupo dinámico y políticas IAM](docs/10_guia_compute_e_iam.md).

## Por dónde empezar

Elige el recorrido que corresponde al estado de tu instalación.

| Tu situación | Recorrido |
| --- | --- |
| Vas a instalar desde cero | Sigue la [guía de Compute e IAM](docs/10_guia_compute_e_iam.md), desde el compartimento hasta el servicio y el túnel SSH |
| La VM y la aplicación ya están preparadas | Comprueba el [servicio de la aplicación](docs/10_guia_compute_e_iam.md#mantener-la-aplicación-activa), abre el [túnel SSH](docs/10_guia_compute_e_iam.md#paso-7-túnel-y-pruebas) y realiza la [prueba de dictado](docs/02_prueba_manual.md) |
| Vas a dar acceso a otro participante | Sigue la [guía de entrega y acceso](docs/03_entrega_companero.md) |
| Quieres revisar el código o contribuir | Consulta [Contribuir](CONTRIBUTING.md) y la [validación automatizada](docs/06_colaboracion_y_ci.md) |

La versión con Instance Principal está integrada en `main`. Para instalarla necesitas una instancia OCI Compute en Bogotá (`sa-bogota-1`), permisos IAM, Node.js 24.x, npm y acceso SSH. La guía detalla dónde preparar cada recurso y archivo.

## Usar una instalación preparada

El operador mantiene la aplicación activa en Compute. Desde tu equipo, abre el túnel SSH indicado en la guía. En el navegador abre **http://127.0.0.1:8000**, pulsa **Iniciar dictado**, permite el micrófono y espera **Escuchando**. Dicta contenido ficticio y revisa el texto al detener. Los resultados esperados y errores frecuentes están en la [prueba manual](docs/02_prueba_manual.md).

La aplicación escucha en `127.0.0.1:8000` dentro de Compute. El túnel da acceso a esa dirección desde tu equipo. El navegador también necesita salida WSS directa a Speech para transmitir audio y recibir texto. Al terminar, detén el dictado y cierra el túnel. El operador administra el servicio de la VM.

En **Glosario**, escribe una palabra o frase por línea y pulsa **Publicar glosario**. OCI puede tardar en preparar la personalización. La demo consulta el estado automáticamente y muestra **OCI está preparando el glosario** mientras espera. Cuando aparezca **Glosario disponible**, activa **Usar glosario** para la siguiente sesión. Para comparar, repite el mismo texto con el control apagado. El backend necesita autorización para crear y consultar personalizaciones de Speech en el compartimento configurado. Consulta la [prueba de glosario](docs/02_prueba_manual.md#comparar-con-un-glosario) y la [configuración de almacenamiento del servicio](docs/10_guia_compute_e_iam.md#mantener-la-aplicación-activa).

## Validación y ayuda

Se completaron las 23 pruebas automatizadas, la compilación, la emisión real de sesión mediante Instance Principal y una conexión WSS desde Compute. El participante confirmó que el dictado en su navegador funciona y muestra el texto. El CI del merge a `main` también terminó correctamente. Consulta las versiones, la fecha y el alcance de cada comprobación en [fuentes y validación](docs/04_fuentes_y_validacion.md).

- [Prueba manual y errores frecuentes](docs/02_prueba_manual.md).
- [Instalación para otro participante](docs/03_entrega_companero.md).
- [Revisión de seguridad del repositorio público](docs/11_revision_publicacion_segura.md).
- [Contribuir](CONTRIBUTING.md) y [reportar una vulnerabilidad](SECURITY.md).

Licencia [MIT](LICENSE) · Juan Parra. Las dependencias conservan sus [avisos de terceros](THIRD_PARTY_NOTICES.md).
