# Configuración exclusiva de Instance Principal

Esta rama no utiliza credenciales personales OCI. El backend debe ejecutarse en una instancia OCI Compute de Bogotá autorizada por grupo dinámico y política IAM. Antes de arrancar, sigue la [guía de infraestructura](10_guia_compute_e_iam.md). La identidad la obtiene el SDK desde el entorno de la instancia; no se descarga un token manualmente.

## Preparar .env en Compute

Si estás instalando desde cero, sigue primero el procedimiento de [crear la configuración privada](10_guia_compute_e_iam.md#crear-la-configuración-privada). Allí se indican la terminal, el editor, la ruta, el propietario y los permisos. Esta página sirve como referencia del formato admitido.

La plantilla [`.env.example`](../.env.example) es compartible. El archivo `.env` con el compartimento real es privado y se resuelve desde la raíz de la app, independientemente del directorio de la terminal. Antes de crearlo, comprueba exclusiones con rutas ficticias:

```sh
git check-ignore -v .env .secrets/oci/clave-ficticia.pem
```

El operador crea `.env` sin sobrescribir otro existente y con permisos `600` en Linux. Estos son los dos campos obligatorios, sin comillas.

```dotenv
OCI_REGION=sa-bogota-1
OCI_COMPARTMENT_ID=REEMPLAZAR_CON_OCID_DEL_COMPARTIMENTO
```

Sustituye `REEMPLAZAR_CON_OCID_DEL_COMPARTIMENTO` por el OCID copiado desde **Consola OCI → Identity & Security → Compartments → detalles del compartimento**. El compartimento debe coincidir con el autorizado por IAM. La app rechaza duplicados, campos desconocidos, marcadores pendientes y regiones distintas.

| Dato | Uso |
| --- | --- |
| OCID de la VM | Regla del grupo dinámico en la consola OCI |
| OCID del grupo dinámico | Sentencia de la política IAM |
| OCID del compartimento | Sentencia de la política y OCI_COMPARTMENT_ID en el .env de Compute |
| Clave SSH privada | Conexión del Mac a la VM |

La ruta de la clave SSH se utiliza en el comando `ssh` de la terminal del Mac. El campo opcional `OCI_SPEECH_CUSTOMIZATION_ID` referencia un glosario existente. Una vez activa una publicación de la propia demo, la app usa esa revisión.

Si editas la configuración de una instalación con servicio activo, guarda el archivo y sigue el [procedimiento de reinicio del servicio](10_guia_compute_e_iam.md#volver-a-usar-la-instalación) para aplicar el cambio.

## Migrar desde la versión anterior

No reutilices `.env` con `OCI_CONFIG_FILE` o `OCI_CONFIG_PROFILE`. El operador lo sustituye por el formato de dos campos mostrado arriba, preservando cualquier configuración privada que necesite fuera de esta copia y por su propio procedimiento. La app no abre el config previo, no pide passphrase y no necesita crear ni copiar una API key. Las claves SSH para acceso al sistema operativo son distintas de las claves de firma API y permanecen fuera del repositorio.

## Autenticación y errores

Al iniciar dictado o publicar un glosario, el backend crea el proveedor Instance Principal, comprueba que la instancia esté en Bogotá y llama a Speech. Si la identidad no está disponible, la app informa el fallo. Un rechazo de autorización de OCI se comunica sin volcar respuestas, cabeceras ni tokens.

Si ejecutas el backend en un portátil, podrás validar archivos y build, pero no autenticar una sesión real con este modo. Para dictar usa Compute y el túnel. Revisa metadata, red, reloj, grupo, política y propagación según la guía; no amplíes permisos sin revisar el motivo.

## Referencias y siguiente paso

- [OCI: Instance Principals](https://docs.oracle.com/en-us/iaas/Content/Identity/Tasks/callingservicesfrominstances.htm).
- [Diseño y límites de la PoC](09_diseno_instance_principal.md).

Después de configurar el servicio y abrir el túnel SSH, sigue la [prueba manual](02_prueba_manual.md). La emisión real de sesión se comprobó desde Compute y el participante confirmó el dictado desde su navegador. Las versiones y el alcance de esas comprobaciones están en la [evidencia de validación](04_fuentes_y_validacion.md).
