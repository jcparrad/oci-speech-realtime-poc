# Preparación guiada de Compute e IAM

La rama implementa Instance Principal y cuenta con validación local, emisión real de sesión y conexión WSS desde Compute. El participante confirmó que el dictado con micrófono en su navegador funciona y muestra el texto. Esta guía recoge el procedimiento de preparación revisado con el operador. Todos los nombres y rangos de red son ejemplos genéricos. Sustituir los marcadores únicamente en la consola o configuración privada. Consultar los resultados en la [evidencia de validación](04_fuentes_y_validacion.md).

## Cómo trabajaremos

El usuario realiza cada configuración de OCI. El agente explicará un paso por vez y analizará el resultado antes de avanzar. Basta compartir el estado o un error sanitizado; no enviar claves privadas, tokens, archivos de configuración, capturas completas ni OCID reales al repositorio.

El usuario realiza las pruebas reales desde Compute y la prueba con micrófono desde su navegador con contenido ficticio. El agente prepara instrucciones, valida archivos localmente y analiza resultados sanitizados. Cualquier operación remota del agente requiere una autorización expresa que identifique la operación concreta.

## Paso 1: confirmar alcance y compartimento

En la consola, seleccionar Bogotá (`sa-bogota-1`) para los recursos regionales y un compartimento de prueba autorizado, por ejemplo `speech-poc`. Confirmar con el administrador que se puede crear Compute, red, grupo dinámico y política. No solicitar permisos de administrador global como requisito de ejecución de la app.

Resultado esperado: región y compartimento elegidos, presupuesto y permisos administrativos necesarios confirmados. Guardar identificadores reales solo en las notas privadas del operador.

## Paso 2: preparar red y acceso

Preferir la red aprobada del tenant. Elegir entre una instancia privada accesible por VPN/Bastion, o acceso SSH restringido a las IP autorizadas cuando se permita una IP pública. [OCI Bastion](https://docs.oracle.com/en-us/iaas/Content/Bastion/Concepts/bastionoverview.htm) ofrece acceso restringido y temporal a recursos sin endpoint público. Los comandos de conexión dependen de la modalidad elegida.

| Trayecto | Preparación requerida |
| --- | --- |
| Equipo → Compute | SSH autorizado; NSG/listas y firewall del host coherentes; sin SSH abierto a todo Internet |
| Compute → servicios | DNS y salida HTTPS a Speech e identidad/federación; acceso local al metadata service de OCI |
| Compute → instalación | Salida autorizada a los repositorios de sistema, Node/npm y GitHub que se utilicen |
| Navegador → Speech | Salida HTTPS/WSS desde el equipo del participante |
| Interfaz de la PoC | Puerto 8000 solo en loopback; no abrirlo en reglas de ingreso |

Para una subred privada, definir con el administrador la salida mediante NAT/proxy o rutas de servicio cuando correspondan a los destinos; Bastion por sí solo no proporciona salida a Internet a la máquina. No desactivar la verificación TLS. Revisar reglas heredadas de las security lists además de las del NSG.

Resultado esperado: ruta de acceso y salida acordadas sin exponer la interfaz. Recomendaciones de referencia: [aislar recursos y controlar el acceso](https://docs.oracle.com/en/solutions/oci-best-practices/isolate-resources-and-control-access1.html).

### Crear una VCN con el asistente

Para la modalidad de SSH directo con IPv4 pública, el operador puede preparar una red dedicada con el siguiente recorrido.

1. Abrir **Networking → Virtual cloud networks** y seleccionar el compartimento de la PoC.
2. Abrir **Start VCN Wizard → Create VCN with Internet Connectivity**.
3. Escribir un nombre genérico, por ejemplo `speech-poc-vcn`, y confirmar el compartimento.
4. Revisar los rangos propuestos por el asistente y comprobar que sean compatibles con las redes que se conectarán a la VCN. Como ejemplo, VCN `10.0.0.0/16`, subred pública `10.0.0.0/24` y privada `10.0.1.0/24`.
5. Conservar DNS habilitado y utilizar IPv4 para este recorrido.
6. Revisar la creación de las subredes, Internet Gateway, NAT Gateway y Service Gateway, junto con sus rutas y costos aplicables.
7. Crear la red y esperar el estado **Available**.
8. En la lista de seguridad asociada a la subred pública, editar la regla de ingreso TCP de destino `22`. Establecer como origen la IPv4 pública autorizada seguida de `/32`, conservar los puertos de origen en **All** y la regla con estado, **Stateless = No**.
9. Confirmar que las reglas efectivas de la subred y de los NSG limitan SSH al origen autorizado. Mantener las reglas ICMP necesarias y la salida acordada.

Consultar la IPv4 pública desde el Mac del operador, por ejemplo mediante `curl -4 https://checkip.amazonaws.com`. Con VPN o proxy, confirmar que el origen observado corresponde a la conexión SSH. Si cambia esa dirección, actualizar la regla antes de volver a conectarse.

La ruta pública predeterminada debe apuntar al Internet Gateway. En la subred privada, revisar la salida por NAT y la ruta regional de servicios por Service Gateway. La interfaz de la aplicación se accede mediante el túnel SSH del paso 7.

## Paso 3: crear la máquina

En **Compute → Instances → Create instance**, elegir el compartimento anterior, un nombre genérico como `speech-poc-vm`, imagen Linux soportada y actualizada, y una VM pequeña compatible con Node.js 24.x. Como punto de partida de esta PoC, evaluar 1 OCPU y 4 GB de memoria si la forma permite esos valores; es una propuesta inicial, no una medida de capacidad. El reconocimiento lo realiza Speech, no requiere GPU local.

Seleccionar la VCN, subred y NSG acordados. Cargar únicamente la clave SSH **pública** preparada por el usuario. Mantener la privada fuera del repositorio y del chat. No introducir secretos en nombres, etiquetas, user-data ni capturas. Revisar el precio estimado de la consola, disco, red, NAT y Speech antes de crear; no asumir gratuidad ni disponibilidad de una forma.

Resultado esperado: instancia en **Running**, acceso SSH del operador disponible y OCID de instancia anotado en privado. Seguir los detalles vigentes de [Creating an Instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/launchinginstance.htm).

### Selecciones del recorrido con Ampere A1

La configuración inicial elegida para este recorrido es Oracle Linux 9 y `VM.Standard.A1.Flex`, con 2 OCPU y 12 GB de memoria. Es una propuesta de despliegue de la PoC, cuya ejecución real debe validar el operador. Usar Node.js 24.x para Linux ARM64. La disponibilidad y el costo se confirman en el tenant al crear la instancia.

1. En **Basic information**, seleccionar el compartimento y un nombre genérico como `speech-poc-vm`. Revisar imagen, arquitectura y capacidad.
2. En **Networking**, seleccionar la VCN existente y su subred pública regional.
3. Conservar la asignación automática de IPv4 privada y habilitar la asignación automática de IPv4 pública. Mantener IPv6 desactivado para este recorrido.
4. En **Add SSH keys**, se puede generar un par con **Generate a key pair for me** y descargar ambos archivos. Guardarlos en una carpeta privada excluida de Git. Antes de crear la VM, también se puede seleccionar **Upload public key file (.pub)** y cargar el archivo público descargado. Conservar la clave privada en el equipo del operador.
5. En **Storage**, conservar el tamaño predeterminado del disco de arranque mostrado por la imagen, el cifrado en tránsito habilitado y las claves de cifrado administradas por Oracle. Para este recorrido basta el disco de arranque.
6. En **Review**, revisar que la clave pública esté cargada y que coincidan imagen, capacidad, compartimento, red y almacenamiento. Consultar **View estimated cost** y crear la instancia cuando el operador acepte el importe.
7. Esperar **Running**, anotar el OCID de la instancia en privado y continuar con el grupo dinámico.

La carpeta local `api_keys_ocisicecom/` está excluida por nombre en el `.gitignore` de esta rama. Verificar cualquier otra ubicación privada antes de guardar claves. Los archivos SSH permiten el acceso del operador al sistema. La aplicación obtiene su identidad de OCI mediante Instance Principal.

## Paso 4: crear el grupo dinámico

1. Abrir **Compute → Instances → speech-poc-vm** y confirmar el estado **Running**.
2. Buscar **OCID** en los detalles de la instancia y pulsar **Copy**.
3. En otra pestaña, abrir **Identity & Security → Domains** y seleccionar el dominio correspondiente, por ejemplo **Default**.
4. Abrir **Dynamic groups → Create dynamic group**. En consolas con una organización distinta de IAM, localizar directamente **Dynamic groups**.
5. En **Name**, escribir `speech-poc-dg`.
6. En **Description**, escribir `VM para la PoC de Speech`.
7. En **Matching rules**, copiar la siguiente regla.

```text
instance.id = '<OCID_INSTANCIA>'
```

Dentro del formulario de OCI, seleccionar `<OCID_INSTANCIA>` y pegar el OCID copiado en el paso 2. Conservar las comillas simples alrededor del identificador y pulsar **Create**. Esta regla identifica una única VM como miembro del grupo dinámico.

Resultado esperado, grupo creado con la regla revisada. Las instrucciones de creación y pertenencia se encuentran en la documentación de OCI. [Crear grupo dinámico](https://docs.oracle.com/en-us/iaas/Content/Identity/dynamicgroups/To_create_a_dynamic_group.htm), [reglas de pertenencia](https://docs.oracle.com/en-us/iaas/Content/Identity/dynamicgroups/Writing_Matching_Rules_to_Define_Dynamic_Groups.htm).

## Paso 5: conceder acceso a Speech

El administrador crea la política en un ámbito que pueda conceder permisos sobre el compartimento destino. Para conceder acceso en el compartimento de esta PoC, completar este recorrido en la consola.

1. Abrir `speech-poc-dg` y copiar su OCID a una nota privada temporal.
2. Abrir **Identity & Security → Compartments → speech-poc** y copiar el OCID del compartimento a la misma nota privada.
3. Abrir **Identity & Security → Policies**, seleccionar el compartimento `speech-poc` y pulsar **Create policy**.
4. En **Name**, escribir `speech-poc-instance-principal-policy`.
5. En **Description**, escribir `Acceso de la VM de la PoC a Speech en su compartimento`.
6. Confirmar el compartimento destino en el formulario.
7. En **Policy Builder**, activar **Show manual editor** y copiar la siguiente sentencia.

```text
Allow dynamic-group id <OCID_GRUPO_DINAMICO> to manage ai-service-speech-family in compartment id <OCID_COMPARTIMENTO_SPEECH>
```

Dentro del editor de OCI, sustituir `<OCID_GRUPO_DINAMICO>` por el identificador copiado del grupo y `<OCID_COMPARTIMENTO_SPEECH>` por el identificador copiado del compartimento. Reemplazar cada marcador completo, incluidos sus signos `<` y `>`. Pulsar **Create**.

### Dónde se utiliza cada identificador

| Identificador | Dónde se copia en OCI | Dónde se utiliza |
| --- | --- | --- |
| OCID de la VM | Compute → Instances → detalles de la VM | Regla de pertenencia del grupo dinámico, entre comillas simples |
| OCID del grupo dinámico | Domains → dominio → Dynamic groups → detalles del grupo | Sentencia de la política, después de dynamic-group id |
| OCID del compartimento | Compartments → detalles del compartimento | Sentencia de la política y OCI_COMPARTMENT_ID del .env privado de la app |

Los identificadores reales se completan en OCI y en la configuración privada de la instalación. El repositorio compartido conserva los marcadores de esta guía.

En la carpeta de la aplicación dentro de la VM, el usuario creará un archivo `.env` con permisos `600` y estos dos campos.

```dotenv
OCI_REGION=sa-bogota-1
OCI_COMPARTMENT_ID=<OCID_COMPARTIMENTO_SPEECH>
```

Sustituir el marcador del compartimento al preparar esa instalación. `.env` está excluido de Git. `.env.example` contiene la plantilla compartida. La aplicación obtiene la identidad de la instancia mediante el SDK de OCI.

Es una **política candidata amplia dentro de Speech y de un compartimento**, no el permiso mínimo exacto certificado. La documentación oficial admite sujetos dynamic-group y el agregado `ai-service-speech-family`, pero su tabla no identifica específicamente `CreateRealtimeSessionToken`. Se verificará el resultado en la prueba autorizada; no ampliar a toda la tenancy si falla. No añadir `manage all-resources`, `any-user` ni permisos de Object Storage a este flujo en vivo. Referencia: [About Speech Policies](https://docs.oracle.com/en-us/iaas/Content/speech/using/policies.htm).

El OCID de compartimento configurado en la app deberá ser el autorizado por la política. Si la regla de pertenencia se modifica, Oracle indica prever aproximadamente una hora para que tenga efecto; no prometer propagación inmediata. [Actualización de grupos dinámicos](https://docs.oracle.com/en-us/iaas/Content/Identity/dynamicgroups/Updating_Dynamic_Groups.htm).

Resultado esperado: política y regla revisadas por el operador; propagación considerada. Si esta amplitud no es aceptable, detener la preparación y confirmar con Oracle el permiso más restrictivo antes de probar.

## Paso 6: preparar sistema y revisión de código

El operador actualiza el sistema y prepara Node.js 24.x, npm y Git por el procedimiento aprobado para la imagen. Usar una cuenta de aplicación sin sudo para ejecutar Node; reservar privilegios administrativos para instalación y mantenimiento. Limitar quién puede entrar a la VM.

Para probar esta rama, seleccionar `feature/instance-principal` del repositorio remoto y registrar la revisión exacta que se desplegará. También se puede transferir el paquete revisado por lista permitida. El `.env` se creará en destino con región y compartimento. Las claves, los logs y el audio permanecen en las ubicaciones privadas del operador.

Se espera Node.js 24.x, una revisión identificada de la rama, instalación desde lockfile y la aplicación escuchando en `127.0.0.1:8000`. El siguiente recorrido concreta esos pasos para Oracle Linux 9 ARM64.

### Instalar en Oracle Linux 9 ARM64

El operador puede ejecutar este recorrido en una VM nueva. Los pasos con `sudo` preparan el sistema. La cuenta `speechpoc` ejecuta la aplicación.

```sh
sudo dnf module list nodejs
sudo dnf -y module install nodejs:24/common
sudo dnf -y install git
node --version
npm --version
git --version
```

Confirmar que Node pertenece a la versión mayor 24. Este procedimiento usa el módulo oficial disponible para la imagen validada. [Paquetes Node.js de Oracle Linux](https://yum.oracle.com/oracle-linux-nodejs.html).

Antes de crear la cuenta y el directorio, comprobar si ya existe una instalación. En una VM nueva, preparar la cuenta dedicada y descargar la rama.

```sh
sudo useradd --system --create-home --home-dir /opt/speech-poc --shell /sbin/nologin speechpoc
sudo -u speechpoc git clone --branch feature/instance-principal --single-branch https://github.com/jcparrad/oci-speech-realtime-poc.git /opt/speech-poc/app
sudo -u speechpoc sh -c 'cd /opt/speech-poc/app && git rev-parse HEAD && npm ci --no-audit --no-fund && npm run check && npm test && npm run build'
```

Preparar `/opt/speech-poc/app/.env` con los dos campos del paso 5, asignar su propietario a `speechpoc:speechpoc` y permisos `600`. Introducir el compartimento autorizado en la configuración privada de la VM. El operador también puede obtener ese identificador desde metadata de su propia instancia, manteniéndolo dentro del entorno.

### Mantener la aplicación activa

En la instalación validada se configuró `/etc/systemd/system/speech-poc.service` con el siguiente contenido. Este servicio inicia la aplicación al arrancar la VM y la reinicia si termina con error.

```ini
[Unit]
Description=OCI Speech realtime PoC
Wants=network-online.target
After=network-online.target

[Service]
Type=simple
User=speechpoc
Group=speechpoc
WorkingDirectory=/opt/speech-poc/app
ExecStart=/usr/bin/node /opt/speech-poc/app/dist/server/main.js
Restart=on-failure
RestartSec=5
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict

[Install]
WantedBy=multi-user.target
```

Activar y comprobar el servicio después de preparar la configuración privada.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now speech-poc.service
systemctl is-active speech-poc.service
ss -ltn 'sport = :8000'
```

Se espera `active` y una escucha en `127.0.0.1:8000`. Para detener la aplicación y desactivar su arranque automático, el operador puede usar `sudo systemctl disable --now speech-poc.service`.

## Paso 7: túnel y pruebas

Para SSH directo o un alias ya preparado por el operador, mantener el mismo puerto local y remoto:

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8000:127.0.0.1:8000 <ALIAS_SSH_PREPARADO>
```

El usuario abre `http://127.0.0.1:8000`. El alias y la clave privada permanecen en su configuración local. Bastion puede requerir un comando o ProxyCommand adicional obtenido de su sesión; se adaptará cuando se elija esa modalidad. Referencia de acceso: [Connecting to an Instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/accessinginstance.htm).

Para una conexión directa desde macOS con clave descargada, sustituir los marcadores en la terminal privada del operador.

```sh
chmod 600 <RUTA_CLAVE_SSH_PRIVADA>
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8000:127.0.0.1:8000 -i <RUTA_CLAVE_SSH_PRIVADA> opc@<IP_PUBLICA_VM>
```

Mantener esa terminal abierta mientras se utiliza la aplicación. Detener el túnel con `Ctrl+C` al terminar. El puerto local 8000 debe estar disponible antes de abrir el túnel.

El usuario verificará desde Compute la app y la obtención del token, sin imprimirlo ni persistirlo. También comprobará micrófono, WSS y dictado ficticio. No usar `curl` que imprima la respuesta del endpoint de sesión, `set -x`, volcados de variables ni trazas detalladas del SDK.

Resultado esperado: comprobaciones separadas de configuración, identidad, autorización y dictado. Una página abierta no demuestra acceso a Speech; un token obtenido no demuestra transcripción.

## Diagnóstico, cierre y siguiente paso

| Situación | Revisar antes de cambiar permisos |
| --- | --- |
| No hay SSH/túnel | Ruta, sesión Bastion, NSG/lista, firewall y servicio SSH |
| Identidad no disponible | Ejecución real en OCI Compute, metadata accesible y reloj del sistema |
| Speech rechaza autorización | Regla de instancia, grupo, política, compartimento y propagación |
| WSS no conecta | Salida del navegador, proxy corporativo y endpoint regional |
| No hay audio | Permiso del navegador, dispositivo y contexto localhost |

Registrar solo éxito o código de error sanitizado. Al terminar, el operador revisará qué recursos se pueden apagar o retirar, incluida la política de prueba y el almacenamiento que siga facturando.

El siguiente paso es preparar el entorno tras aceptar la validación local de la rama. Cuando llegue la preparación del tenant, empezaremos juntos por el paso 1 y no se solicitarán todos los datos del entorno por adelantado.
