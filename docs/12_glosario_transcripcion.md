# Glosario de transcripción en OCI Speech

La demo permite escribir, publicar y usar un glosario desde la misma pantalla de dictado. El glosario es una lista de palabras y frases que Oracle ASR, el modelo de reconocimiento automático de voz de OCI Speech, puede tener en cuenta al convertir el audio en texto. Sirve para orientar el reconocimiento de siglas, nombres de lugares y expresiones propias de la recepción de denuncias. [Personalizaciones de OCI Speech](https://docs.oracle.com/es-ww/iaas/Content/speech/using/using-customizations-create.htm)

Por ejemplo, para el dictado ficticio «Radiqué en el **SPOA** una denuncia por **hurto calificado** en **Quibdó**», se pueden publicar los tres términos resaltados, uno por línea.

## Publicar y usar un glosario

Con la demo abierta, realiza el siguiente recorrido con datos ficticios. Si necesitas acceder a una instalación preparada, sigue las [instrucciones de acceso del README](../README.md#usar-una-instalación-preparada).

1. En **Glosario**, escribe una palabra o frase por línea.
2. Pulsa **Publicar glosario**. OCI puede tardar en preparar la personalización. Mientras aparece **OCI está preparando el glosario**, la app consulta el estado automáticamente y mantiene deshabilitado el botón de publicación.
3. Cuando aparezca **Glosario disponible**, marca **Usar glosario** y pulsa **Iniciar dictado**. La selección se aplica al iniciar esa sesión.
4. Para observar el reconocimiento en ambas condiciones, repite la misma frase en otra sesión con **Usar glosario** apagado. Sigue la [prueba de comparación](02_prueba_manual.md#comparar-con-un-glosario).

Si ya había un glosario activo, puedes seguir usándolo mientras OCI prepara la nueva revisión. Si la tarjeta muestra un error, comparte el mensaje visible con el equipo que administra la demo por el canal acordado.

## Cómo funciona

Al publicar, el servidor TypeScript usa **Instance Principal**, la identidad de la instancia de OCI, para crear la personalización y consultar su estado. Cuando OCI confirma que está activa, la demo ofrece la revisión para el dictado.

Al iniciar una sesión con **Usar glosario** marcado, el navegador indica la personalización al abrir la conexión segura WebSocket con OCI Speech. Por esa conexión envía el audio y recibe el texto. Con el control apagado, la app usa el modelo base. Si OCI rechaza la carga de la personalización solicitada, la interfaz muestra un error de sesión. [Live Transcribe de OCI Speech](https://docs.oracle.com/en-us/iaas/Content/speech/using/using-live-transcribe.htm) · [Parámetros de sesión de OCI Speech](https://docs.oracle.com/en-us/iaas/tools/java/latest/com/oracle/bmc/aispeech/model/RealtimeParameters.Builder.html)

## Dónde está en el repositorio

El glosario se integró en `main` mediante el [PR #12](https://github.com/jcparrad/oci-speech-realtime-poc/pull/12), en el commit [`119df6b`](https://github.com/jcparrad/oci-speech-realtime-poc/commit/119df6b7cb78064011e7ad5125e924f6961fc879).

| Archivo | Qué encontrarás |
| --- | --- |
| [`src/client/index.html`](../src/client/index.html) y [`src/client/app.ts`](../src/client/app.ts) | Tarjeta **Glosario**, estados de publicación y control de uso. |
| [`src/server/http.ts`](../src/server/http.ts) y [`src/server/glossary.ts`](../src/server/glossary.ts) | API de la demo, creación de la personalización, consulta de estado y selección de la revisión activa. |
| [`src/client/connection.ts`](../src/client/connection.ts) | Parámetros que solicitan la personalización al abrir el WebSocket. |
| [`docs/01_credenciales.md`](01_credenciales.md) | Configuración de Instance Principal y referencia opcional a un glosario existente. |

## Qué se verificó en la demo

Se verificó que un glosario publicado desde la interfaz quedara disponible en OCI y que la demo transcribiera audio. Medir el efecto del glosario sobre la precisión requiere una comparación controlada.
