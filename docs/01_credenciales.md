# Configuración exclusiva de Instance Principal

Esta rama no utiliza credenciales personales OCI. El backend debe ejecutarse en una instancia OCI Compute de Bogotá autorizada por grupo dinámico y política IAM. Antes de arrancar, sigue la [guía de infraestructura](10_guia_compute_e_iam.md). La identidad la obtiene el SDK desde el entorno de la instancia; no se descarga un token manualmente.

## Preparar .env en Compute

La plantilla [`.env.example`](../.env.example) es compartible. El archivo `.env` con el compartimento real es privado y se resuelve desde la raíz de la app, independientemente del directorio de la terminal. Antes de crearlo, comprueba exclusiones con rutas ficticias:

```sh
git check-ignore -v .env .secrets/oci/clave-ficticia.pem
```

El operador crea `.env` sin sobrescribir otro existente y con permisos `600` en Linux. Su contenido consta exactamente de dos campos, sin comillas:

```dotenv
OCI_REGION=sa-bogota-1
OCI_COMPARTMENT_ID=REEMPLAZAR_CON_OCID_DEL_COMPARTIMENTO
```

Sustituye el placeholder únicamente en el archivo privado. El compartimento debe coincidir con el autorizado por IAM. No publiques el valor ni el archivo. Se rechazan duplicados, campos desconocidos, placeholders y regiones distintas. La app no combina `.env` con variables del proceso; no imprime los valores que fallan.

## Migrar desde la versión anterior

No reutilices `.env` con `OCI_CONFIG_FILE` o `OCI_CONFIG_PROFILE`. El operador lo sustituye por el formato de dos campos mostrado arriba, preservando cualquier configuración privada que necesite fuera de esta copia y por su propio procedimiento. La app no abre el config previo, no pide passphrase y no necesita crear ni copiar una API key. Las claves SSH para acceso al sistema operativo son distintas de las claves de firma API y permanecen fuera del repositorio.

## Autenticación y errores

Al iniciar dictado, el backend crea el proveedor Instance Principal, comprueba que la instancia esté en Bogotá y llama a Speech. Si la identidad no está disponible responde `503` con un mensaje sanitizado. Un rechazo de autorización de OCI se comunica sin volcar respuestas, cabeceras ni tokens. No hay fallback a perfiles, claves o usuario de consola.

Si ejecutas el backend en un portátil, podrás validar archivos y build, pero no autenticar una sesión real con este modo. Para dictar usa Compute y el túnel. Revisa metadata, red, reloj, grupo, política y propagación según la guía; no amplíes permisos sin revisar el motivo.

## Referencias y siguiente paso

- [OCI: Instance Principals](https://docs.oracle.com/en-us/iaas/Content/Identity/Tasks/callingservicesfrominstances.htm).
- [Diseño y límites de la PoC](09_diseno_instance_principal.md).

Después de configurar el servicio y abrir el túnel SSH, sigue la [prueba manual](02_prueba_manual.md). La emisión real de sesión se comprobó desde Compute y el participante confirmó el dictado desde su navegador. Las versiones y el alcance de esas comprobaciones están en la [evidencia de validación](04_fuentes_y_validacion.md).
