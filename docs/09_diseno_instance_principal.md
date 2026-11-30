# Diseño de la PoC con Instance Principal

Estado: diseño aprobado como alcance, pendiente de implementación. Esta guía describe el comportamiento objetivo de la rama `feature/instance-principal`; el código existente todavía usa API key. No ejecutar el inicio rápido anterior esperando Instance Principal hasta completar la adaptación.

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

## Contrato que se implementará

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

## Adaptación prevista de archivos

- `src/server/config.ts`, `auth.ts` y `main.ts`: eliminar carga de claves y passphrase, validar configuración y construir proveedor de instancia bajo demanda.
- `.env.example`, README, alcance y guías: reemplazar instrucciones operativas de API key. Retirar `config/oci-config.example` de la rama y del inventario. Conservar evidencia histórica claramente rotulada.
- Pruebas: configuración válida/inválida, identidad no disponible, ausencia de fallback, emisión de sesión con dobles y errores sanitizados. Ninguna prueba de CI contactará OCI.
- Documentación e imágenes: la lámina antigua de autorización y las etiquetas de backend local necesitan actualización en la implementación para evitar contradicciones.
- Empaquetador e inventario: actualizar instrucciones generadas, incluir guías nuevas y conservar distribución por lista permitida.

## Validación y siguiente paso

Esta entrega valida el diseño y la documentación. No prueba obtención de token, WSS ni transcripción. La siguiente fase implementará estos contratos y ejecutará tipos, tests y build localmente. Después, el usuario preparará OCI siguiendo la guía, con acompañamiento paso a paso; las pruebas del agente desde Compute necesitarán el destino y alcance acordados.
