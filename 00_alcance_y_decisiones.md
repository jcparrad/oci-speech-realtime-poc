# Alcance de la PoC con Instance Principal

Ejemplo de dictado con resultados parciales y finales para explorar OCI Speech usando contenido ficticio. El backend corre en OCI Compute con identidad de instancia; sin SSO ni API keys personales. No acredita precisión sectorial ni uso en producción.

## Arquitectura

El participante abre la interfaz en localhost a través de un túnel SSH. El backend Node escucha solo en loopback dentro de Compute y obtiene un token temporal mediante `CreateRealtimeSessionToken`. Autentica esa solicitud exclusivamente con Instance Principal. El navegador transmite audio directamente a OCI por WSS y recibe texto; Compute no retransmite ni guarda ese audio.

## Configuración de esta edición

| Parámetro | Valor |
| --- | --- |
| Región de Compute y Speech | Bogotá, `sa-bogota-1` |
| Modelo y dominio | Oracle ASR, general |
| Idioma | Español, `es-ES` |
| Puntuación | Automática, `AUTO` |
| Silencio parcial/final | 0 / 1.000 ms |
| Estabilidad parcial | `MEDIUM` |
| Duración local máxima | Cinco minutos por sesión |
| Compartimento | OCID autorizado para la identidad de instancia |

Son decisiones de la PoC, no garantías de latencia, precisión o cuota. IAM determina el acceso efectivo. La política candidata de la [guía de OCI](docs/10_guia_compute_e_iam.md) es amplia dentro de Speech y del compartimento; no se presenta como mínimo exacto.

## Identidad y configuración

El `.env` ignorado solo contiene `OCI_REGION` y `OCI_COMPARTMENT_ID`. La app no lee claves personales ni config/perfiles OCI y no hereda variables para seleccionar otra identidad. Los campos del formato anterior se rechazan. La identidad de instancia se inicializa bajo demanda, comprueba región y el SDK administra su material temporal. [Configuración](docs/01_credenciales.md).

Instance Principal identifica al backend, no a las personas. Acceder por SSH a Compute implica poder aprovechar los permisos de la instancia. Esta PoC no administra usuarios ni atribuye consumo individual. Cada participante usa un acceso SSH autorizado; no se comparte una clave privada para dar acceso.

## Comportamiento y límites

Se conservan las validaciones de Host/Origin, método, tamaño de cuerpo y limitación global de emisión de un token cada cinco segundos. Hay un dictado activo por interfaz; no hay reparto de cuotas ni gestión multiusuario. El túnel debe usar el mismo puerto en ambos extremos por las validaciones actuales.

Se sustituyen parciales y consolidan finales sin repetir cada actualización. Al detener, se vacía el último bloque y se espera hasta cinco segundos; una espera agotada no garantiza recepción completa. No hay reenvío o reconexión automática, almacenamiento duradero ni escucha HTTP pública.

## Criterios de aceptación y siguiente paso

Instalación mediante lockfile, tipos, build y tests sintéticos sin conexiones a OCI; ejemplos coherentes, exclusión de datos reales y paquete por lista permitida. La [validación](docs/04_fuentes_y_validacion.md) distingue comprobaciones locales y pruebas reales. La preparación del tenant la realiza el usuario siguiendo la guía paso a paso; las pruebas remotas del agente se concretarán antes de conectar.
