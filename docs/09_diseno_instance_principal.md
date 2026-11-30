# Diseño de la PoC con Instance Principal

El diseño se integró en `main` con validación local, emisión real de sesión y conexión WSS desde Compute. El participante confirmó el dictado con micrófono desde el navegador. Consultar la [evidencia de validación](04_fuentes_y_validacion.md).

## Objetivo y recorrido

El backend se ejecutará en OCI Compute y solicitará tokens de Speech con la identidad de esa instancia. El navegador seguirá enviando audio directamente a Speech. Sin SSO, cuentas de aplicación ni fallback a API keys.

```mermaid
sequenceDiagram
    participant N as Navegador del participante
    participant C as Backend en Compute, loopback
    participant I as Identidad de instancia OCI
    participant S as OCI Speech
    N->>C: Solicita sesión mediante túnel SSH
    C->>I: SDK obtiene identidad temporal
    C->>S: CreateRealtimeSessionToken firmado
    S-->>C: Token temporal de Speech
    C-->>N: Token en memoria
    N->>S: WSS, autenticación y audio ficticio
    S-->>N: Transcripción parcial y final
```

El túnel transporta la interfaz y la solicitud de token. El audio y texto del WSS no pasan por el túnel ni por el backend. El equipo del participante necesita acceso al endpoint de Speech por HTTPS/WSS.

Oracle documenta un servidor que obtiene el JWT de Speech y recomienda Instance Principal para autenticarlo en su [integración de Speech del Web SDK](https://docs.oracle.com/en-us/iaas/digital-assistant/doc/features-oracle-web.html). Es evidencia del patrón, sin requerir Digital Assistant como componente de esta PoC.

## Contrato implementado

| Elemento | Decisión de esta PoC |
| --- | --- |
| Autenticación | Proveedor Instance Principal de `oci-common`, sin selección automática de otras identidades |
| Inicialización | Diferida hasta la solicitud de sesión; las comprobaciones locales con mocks no contactan metadata ni OCI |
| Configuración | Solo `OCI_REGION=sa-bogota-1` y `OCI_COMPARTMENT_ID`, en `.env` ignorado; ningún dato real en plantillas |
| Región | Compute y Speech en Bogotá para esta PoC; rechazar incoherencias de región antes de emitir tokens |
| Escucha | `127.0.0.1:8000`; conservar validación de Host/Origin, método y tamaño de solicitud |
| Tokens | Solicitar al iniciar dictado; no persistir, registrar, incluir en URLs ni devolver errores completos del SDK |
| Errores | Mensajes sanitizados para configuración, identidad no disponible y autorización rechazada |
| Acceso | SSH/túnel previamente autorizado; sin acceso HTTP público ni login de aplicación |

El `.env` objetivo contendrá únicamente región y compartimento. Rechazar los campos antiguos de perfil/configuración en ese archivo con una indicación de migración; no buscar ni abrir el config anterior. No usar un proveedor encadenado, `DEFAULT`, variables de claves ni archivos del hogar como fallback.

El SDK fijado en el lockfile incluye `InstancePrincipalsAuthenticationDetailsProviderBuilder.build()`. La firma se contrastó con los tipos instalados de `oci-common`; no se inicializó el proveedor. La [referencia oficial TypeScript](https://docs.oracle.com/en-us/iaas/tools/typescript/latest/classes/_common_lib_auth_instance_principals_authentication_detail_provider_.instanceprincipalsauthenticationdetailsproviderbuilder.html) documenta ese builder. La autenticación efectiva queda por verificar en Compute.

## Límites de identidad y permisos

La identidad de la instancia identifica al backend, no a cada persona que dicta. Quien tenga acceso al sistema operativo puede aprovechar los permisos concedidos a la instancia; por eso se restringirá el acceso SSH. OCI concede además `compartment_inspect` a Instance Principals: una política acotada de Speech no elimina ese permiso inherente. Véase [Calling Services from an Instance](https://docs.oracle.com/en-us/iaas/Content/Identity/Tasks/callingservicesfrominstances.htm).

La política candidata y su limitación están en la [guía de configuración](10_guia_compute_e_iam.md). No se crearán buckets ni permisos de almacenamiento para este flujo. No se añade conservación de audio, medición de calidad ni atribución individual de consumo.

## Archivos adaptados

- `src/server/config.ts`, `auth.ts` y `main.ts`: eliminar carga de claves y passphrase, validar configuración y construir proveedor de instancia bajo demanda.
- `.env.example`, README, alcance y guías: reemplazar instrucciones operativas de API key. Retirar `config/oci-config.example` de la rama y del inventario. Conservar evidencia histórica claramente rotulada.
- Pruebas: configuración válida/inválida, identidad no disponible, ausencia de fallback, emisión de sesión con dobles y errores sanitizados. Ninguna prueba de CI contactará OCI.
- Documentación e imágenes: los diagramas de autorización y recorrido se mantienen como Mermaid, sin rótulos antiguos de API key; los PNG generales de endpoint y concurrencia se conservan.
- Empaquetador e inventario: actualizar instrucciones generadas, incluir guías nuevas y conservar distribución por lista permitida.

## Validación y siguiente paso

La implementación cuenta con pruebas locales con dobles de proveedor y Speech; no acredita obtención de token, WSS ni transcripción reales. El usuario preparará OCI siguiendo la guía con acompañamiento paso a paso. Las pruebas del agente desde Compute necesitarán el destino y alcance acordados.
