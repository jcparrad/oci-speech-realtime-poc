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

Estos parámetros definen el comportamiento de esta PoC. IAM determina el acceso efectivo. La política de la [guía de OCI](docs/10_guia_compute_e_iam.md) permitió obtener sesiones reales y concede administración de la familia Speech dentro de un compartimento. La granularidad mínima exacta para emitir sesiones sigue pendiente de confirmar.

## Identidad y configuración

El `.env` ignorado solo contiene `OCI_REGION` y `OCI_COMPARTMENT_ID`. La app no lee claves personales ni config/perfiles OCI y no hereda variables para seleccionar otra identidad. Los campos del formato anterior se rechazan. La identidad de instancia se inicializa bajo demanda, comprueba región y el SDK administra su material temporal. [Configuración](docs/01_credenciales.md).

Instance Principal identifica al backend, no a las personas. Acceder por SSH a Compute implica poder aprovechar los permisos de la instancia. Esta PoC no administra usuarios ni atribuye consumo individual. Cada participante usa un acceso SSH autorizado; no se comparte una clave privada para dar acceso.

## Comportamiento y límites

Se conservan las validaciones de Host/Origin, método, tamaño de cuerpo y limitación global de emisión de un token cada cinco segundos. Hay un dictado activo por interfaz; no hay reparto de cuotas ni gestión multiusuario. El túnel debe usar el mismo puerto en ambos extremos por las validaciones actuales.

Se sustituyen parciales y consolidan finales sin repetir cada actualización. Al detener, se vacía el último bloque y se espera hasta cinco segundos; una espera agotada no garantiza recepción completa. No hay reenvío o reconexión automática, almacenamiento duradero ni escucha HTTP pública.

## Evaluar una adopción en producción

El propósito principal del repositorio es demostrativo y educativo, según el [aviso de uso del README](README.md#uso-demostrativo-y-producción). Para evaluar una adopción, considera la exactitud de las transcripciones en tu contexto, las cuotas y costos, la carga concurrente, el control de acceso, el tratamiento de datos, la supervisión y la recuperación ante fallos. Define tus propios criterios de aceptación y responsabilidades operativas.

El dictado confirmado por un participante acredita el recorrido funcional documentado. Las mediciones de precisión, latencia y carga necesitan pruebas específicas con los requisitos del entorno de destino.

## Criterios de aceptación y siguiente paso

La instalación mediante lockfile, los tipos, la compilación y las 23 pruebas automatizadas se completaron correctamente. También se validaron la emisión de sesión y la conexión WSS desde Compute. El participante confirmó el dictado con micrófono desde el navegador. La [evidencia de validación](docs/04_fuentes_y_validacion.md) registra el alcance de cada comprobación. Las mediciones de precisión, latencia y carga requieren pruebas específicas.

Para una instalación nueva, el operador sigue la [guía de Compute e IAM](docs/10_guia_compute_e_iam.md) y el participante completa la [prueba manual](docs/02_prueba_manual.md).
