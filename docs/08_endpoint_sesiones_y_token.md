# OCI Speech: endpoint, identidad de instancia y sesiones

OCI Speech ejecuta el motor de voz a texto. La PoC captura audio, solicita autorización y muestra los resultados; no instala un motor de reconocimiento en Compute.

## Endpoint regional

```text
wss://realtime.aiservice.sa-bogota-1.oci.oraclecloud.com/ws/transcribe/stream
```

`wss` es WebSocket cifrado, `sa-bogota-1` identifica Bogotá y la ruta corresponde a transcripción en vivo. La dirección se comparte entre organizaciones; conocerla no concede acceso a sus recursos. Cada conexión requiere su autorización.

![Organizaciones con autorización propia usando el mismo endpoint regional.](imagenes/speech/01_endpoint_compartido.png)

La dirección permanece entre dictados. Cada dictado abre y cierra una conexión temporal; no crea otro endpoint. Compute aloja nuestra aplicación y la emisión de tokens, no el motor Speech.

## Instance Principal y token de Speech

| Elemento | Función en esta rama |
| --- | --- |
| Instance Principal | Identifica al backend en Compute; OCI administra sus certificados temporales |
| Grupo dinámico y política | Determinan qué instancia puede solicitar acceso y en qué compartimento |
| `.env` privado | Fija región Bogotá y compartimento; no contiene una clave personal |
| Token temporal de Speech | Lo emite OCI y lo usa el navegador para autenticar su WSS |

No se usan API keys personales, perfiles de usuario ni SSO. La autorización de la instancia y el token de Speech son dos piezas distintas: arrancar el servidor no crea una sesión de transcripción.

```mermaid
sequenceDiagram
    participant N as Navegador, localhost
    participant B as Backend en Compute
    participant I as Identidad OCI de la instancia
    participant S as OCI Speech
    N->>B: POST /api/speech/session mediante SSH
    B->>I: SDK obtiene Instance Principal bajo demanda
    B->>S: Solicitud firmada de token para el compartimento
    S-->>B: Token temporal de Speech
    B-->>N: Token, solo en memoria
    N->>S: WSS, autenticación TOKEN
    N->>S: Audio del micrófono
    S-->>N: Texto parcial y final
```

El SDK comprueba la región de la instancia antes de llamar a Speech. Si falla la identidad, la app no busca otra configuración. El navegador recibe el token de Speech, nunca el material de firma de la instancia. El token no se añade a la URL ni se guarda en archivos; sigue siendo sensible mientras sea válido.

## Audio y texto

```mermaid
flowchart LR
    N[Navegador del participante] -->|Audio por WSS| S[OCI Speech]
    S -->|Texto por el mismo WSS| N
    N -. Interfaz y token por tunel SSH .-> C[Backend en Compute, loopback]
```

El audio va directamente del navegador a Speech. El túnel SSH solo transporta interfaz y solicitudes de token, por lo que una red que permita SSH pero bloquee WSS aún puede impedir el dictado. La aplicación no guarda automáticamente audio o texto; el visor sí contiene lo dictado.

Al detener, se solicita un resultado final y se espera hasta cinco segundos. Ese tiempo y el límite local de cinco minutos no equivalen al plazo de validez del token ni garantizan reconocimiento completo. Cerrar el WSS no demuestra revocación instantánea del token.

## Sesiones simultáneas

![Sesiones A, B y C separadas al mismo endpoint regional.](imagenes/speech/04_sesiones_simultaneas.png)

Cada flujo necesita su token/conexión y mantiene audio y resultados separados. La capacidad depende de cuotas y límites efectivos del tenant y región; verificar los [límites de Speech](https://docs.oracle.com/en-us/iaas/Content/speech/using/speech.htm) antes de una prueba concurrente.

Esta PoC permite un dictado por interfaz y limita globalmente la emisión a una solicitud cada cinco segundos. No administra cupos ni identifica personas. Instance Principal identifica al servidor y no aporta por sí mismo autenticación individual.

## Fuentes y validación

- [Oracle: Instance Principals](https://docs.oracle.com/en-us/iaas/Content/Identity/Tasks/callingservicesfrominstances.htm).
- [Oracle Web SDK: obtención de JWT de Speech con un servidor](https://docs.oracle.com/en-us/iaas/digital-assistant/doc/features-oracle-web.html).
- [Oracle: SDK web de Speech realtime](https://github.com/oracle/oci-ai-speech-realtime-web-sdk).
- [Configuración de esta PoC](../src/shared/settings.ts), [emisión del token](../src/server/auth.ts) y [conexión](../src/client/connection.ts).

Actualizado el 30 de noviembre de 2026. Se validaron la emisión real de sesión mediante Instance Principal y la conexión WSS desde Compute con silencio sintético. El participante confirmó que el dictado con micrófono en su navegador funciona y muestra el texto. Consultar la [evidencia de validación](04_fuentes_y_validacion.md) y la [guía de configuración](10_guia_compute_e_iam.md).
