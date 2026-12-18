# Preparación guiada de Compute e IAM

La rama implementa Instance Principal y cuenta con validación local, emisión real de sesión y conexión WSS desde Compute. El participante confirmó que el dictado con micrófono en su navegador funciona y muestra el texto. Esta guía recoge el procedimiento de preparación revisado con el operador. Todos los nombres y rangos de red son ejemplos genéricos. Sustituir los marcadores únicamente en la consola o configuración privada. Consultar los resultados en la [evidencia de validación](04_fuentes_y_validacion.md).

## Antes de empezar

Este recorrido utiliza un Mac, Oracle Linux 9 ARM64 y acceso SSH directo a la VM con IPv4 pública. Necesitas permisos para preparar compartimento, red, Compute, grupo dinámico y política, y un presupuesto aprobado para los recursos. Los administradores del tenant pueden repartir estas tareas entre distintas personas.

| Ubicación indicada en un paso | Dónde realizar la acción |
| --- | --- |
| Consola OCI | Navegador con tu sesión de administración de OCI |
| Terminal del Mac | Terminal local de tu equipo |
| Terminal de la VM | Terminal del Mac después de conectarte por SSH, con usuario opc |
| Navegador de dictado | Navegador del Mac que abrirá http://127.0.0.1:8000 |

Los textos como `<OCID_INSTANCIA>` son marcadores. Cada paso indica de dónde obtener el dato y dónde pegarlo. Completa los valores reales en la consola o en archivos privados de tu instalación. Las pruebas de dictado usan contenido ficticio. El usuario realiza las operaciones de consola y las pruebas reales. Una operación remota del agente requiere autorización expresa para esa operación.

Si ya tienes la instalación preparada, ve a [volver a usar la instalación](#volver-a-usar-la-instalación).

## Paso 1: confirmar alcance y compartimento

En la consola, seleccionar Bogotá (`sa-bogota-1`) para los recursos regionales y un compartimento de prueba autorizado, por ejemplo `speech-poc`. Confirmar con el administrador que se puede crear Compute, red, grupo dinámico y política. No solicitar permisos de administrador global como requisito de ejecución de la app.

En la **consola OCI**, crea el compartimento si necesitas uno dedicado.

1. Abre **Identity & Security → Compartments**.
2. Selecciona el compartimento padre aprobado y pulsa **Create compartment**.
3. En **Name**, escribe un nombre disponible, por ejemplo `speech-poc`.
4. En **Description**, escribe `Recursos de la PoC de Speech`.
5. Confirma **Parent compartment** y pulsa **Create compartment**.
6. Abre el compartimento creado y comprueba que esté activo. En las siguientes pantallas regionales selecciónalo como destino.

Si ya existe un compartimento aprobado para la PoC, úsalo en los pasos siguientes. Crear un compartimento organiza los recursos. Los permisos efectivos los determina IAM. [Crear un compartimento en OCI](https://docs.oracle.com/en-us/iaas/Content/Identity/compartments/To_create_a_compartment.htm).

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

En la **consola OCI**, abre **Compute → Instances → Create instance**. Usa el compartimento anterior y un nombre genérico como `speech-poc-vm`. El recorrido siguiente concreta la imagen y la capacidad utilizadas en la instalación validada. El reconocimiento de voz lo realiza OCI Speech.

Seleccionar la VCN, subred y NSG acordados. Cargar únicamente la clave SSH **pública** preparada por el usuario. Mantener la privada fuera del repositorio y del chat. No introducir secretos en nombres, etiquetas, user-data ni capturas. Revisar el precio estimado de la consola, disco, red, NAT y Speech antes de crear; no asumir gratuidad ni disponibilidad de una forma.

Resultado esperado: instancia en **Running**, acceso SSH del operador disponible y OCID de instancia anotado en privado. Seguir los detalles vigentes de [Creating an Instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/launchinginstance.htm).

### Selecciones del recorrido con Ampere A1

La instalación validada utilizó Oracle Linux 9 y `VM.Standard.A1.Flex`, con 2 OCPU y 12 GB de memoria. Usa Node.js 24.x para Linux ARM64. Confirma la disponibilidad y el costo en tu tenant al crear la instancia. En la **consola OCI**, completa los pasos siguientes.

1. En **Basic information**, seleccionar el compartimento y un nombre genérico como `speech-poc-vm`. Revisar imagen, arquitectura y capacidad.
2. En **Networking**, seleccionar la VCN existente y su subred pública regional.
3. Conservar la asignación automática de IPv4 privada y habilitar la asignación automática de IPv4 pública. Mantener IPv6 desactivado para este recorrido.
4. En **Add SSH keys**, se puede generar un par con **Generate a key pair for me** y descargar ambos archivos. Guardarlos en una carpeta privada excluida de Git. Antes de crear la VM, también se puede seleccionar **Upload public key file (.pub)** y cargar el archivo público descargado. Conservar la clave privada en el equipo del operador.
5. En **Storage**, conservar el tamaño predeterminado del disco de arranque mostrado por la imagen, el cifrado en tránsito habilitado y las claves de cifrado administradas por Oracle. Para este recorrido basta el disco de arranque.
6. En **Review**, revisar que la clave pública esté cargada y que coincidan imagen, capacidad, compartimento, red y almacenamiento. Consultar **View estimated cost** y crear la instancia cuando el operador acepte el importe.
7. Esperar **Running**, anotar el OCID de la instancia en privado y continuar con el grupo dinámico.

Guarda las claves SSH en una carpeta privada del Mac, por ejemplo `~/.ssh/`, y conserva el archivo público con extensión `.pub` junto a su clave privada. Usarás la privada para conectarte a la VM. La aplicación obtiene su identidad de OCI mediante Instance Principal. Antes de guardar material privado dentro de cualquier copia de trabajo, verifica sus exclusiones de Git.

## Paso 4: crear el grupo dinámico

En la **consola OCI**, completa este procedimiento.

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

Guarda el OCID del compartimento en una nota privada para el paso 6. Allí crearás el `.env` de la aplicación después de descargar el código en la VM.

Esta política permitió obtener sesiones reales en la instalación validada y concede administración de la familia Speech en un compartimento. La documentación oficial admite sujetos dynamic-group y el agregado `ai-service-speech-family`, pero su tabla no identifica específicamente `CreateRealtimeSessionToken`. La granularidad mínima exacta para esa operación sigue pendiente de confirmar. Consultar el alcance de los permisos en la referencia oficial. [About Speech Policies](https://docs.oracle.com/en-us/iaas/Content/speech/using/policies.htm).

El OCID de compartimento configurado en la app deberá ser el autorizado por la política. Si la regla de pertenencia se modifica, Oracle indica prever aproximadamente una hora para que tenga efecto; no prometer propagación inmediata. [Actualización de grupos dinámicos](https://docs.oracle.com/en-us/iaas/Content/Identity/dynamicgroups/Updating_Dynamic_Groups.htm).

Resultado esperado: política y regla revisadas por el operador; propagación considerada. Si esta amplitud no es aceptable, detener la preparación y confirmar con Oracle el permiso más restrictivo antes de probar.

## Paso 6: preparar sistema y revisión de código

### Entrar por SSH desde el Mac

En la **consola OCI**, abre **Compute → Instances → speech-poc-vm**. Confirma **Running** y copia **Public IP address** desde los detalles de acceso de la instancia.

En la **terminal del Mac**, define estos dos valores. Sustituye `REEMPLAZAR_CON_IP_PUBLICA_VM` por la dirección copiada. Sustituye la ruta de ejemplo por la ubicación y el nombre de tu clave privada descargada. Conserva las comillas para las rutas con espacios.

```sh
IP_VM='REEMPLAZAR_CON_IP_PUBLICA_VM'
CLAVE_SSH="$HOME/.ssh/clave-poc.key"
chmod 600 "$CLAVE_SSH"
ssh -i "$CLAVE_SSH" "opc@$IP_VM"
```

En la primera conexión, SSH puede pedir confirmar la identidad del servidor. Comprueba que corresponde a la VM preparada y acepta según el procedimiento de tu organización. La terminal debe quedar conectada como `opc`. A partir de aquí las órdenes se ejecutan en la **terminal de la VM**. [Conectar con una instancia Linux](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/connect-to-linux-instance.htm).

Puedes comprobar la imagen y arquitectura con estas órdenes.

```sh
cat /etc/oracle-release
uname -m
```

Para este recorrido se espera Oracle Linux 9 y `aarch64`. Si ya existe la aplicación con el servicio configurado, continúa en [volver a usar la instalación](#volver-a-usar-la-instalación).

El operador actualiza el sistema y prepara Node.js 24.x, npm y Git por el procedimiento aprobado para la imagen. Usar una cuenta de aplicación sin sudo para ejecutar Node; reservar privilegios administrativos para instalación y mantenimiento. Limitar quién puede entrar a la VM.

Para desplegar la versión integrada, seleccionar `main` del repositorio remoto y registrar la revisión exacta que se desplegará. También se puede transferir el paquete revisado por lista permitida. El `.env` se creará en destino con región y compartimento. Las claves, los logs y el audio permanecen en las ubicaciones privadas del operador.

Se espera Node.js 24.x, una revisión identificada de la rama, instalación desde lockfile y la aplicación escuchando en `127.0.0.1:8000`. El siguiente recorrido concreta esos pasos para Oracle Linux 9 ARM64.

### Instalar en Oracle Linux 9 ARM64

En la **terminal de la VM**, prepara las herramientas de una instalación nueva. Los pasos con `sudo` administran el sistema. La cuenta `speechpoc` ejecutará la aplicación.

```sh
sudo dnf module list nodejs
sudo dnf -y module install nodejs:24/common
sudo dnf -y install git
node --version
npm --version
git --version
```

Confirmar que Node pertenece a la versión mayor 24. Este procedimiento usa el módulo oficial disponible para la imagen validada. [Paquetes Node.js de Oracle Linux](https://yum.oracle.com/oracle-linux-nodejs.html).

Comprueba si existe una instalación previa.

```sh
getent passwd speechpoc
sudo ls -ld /opt/speech-poc/app
```

En una VM nueva, la primera orden termina sin mostrar una cuenta y la segunda indica que la ruta todavía no existe. Si aparece la cuenta o el directorio, revisa esa instalación antes de continuar. Cuando ambos estén ausentes, crea la cuenta dedicada y descarga la rama.

```sh
sudo useradd --system --create-home --home-dir /opt/speech-poc --shell /sbin/nologin speechpoc
sudo -u speechpoc git clone --branch main --single-branch https://github.com/jcparrad/oci-speech-realtime-poc.git /opt/speech-poc/app
sudo -u speechpoc sh -c 'cd /opt/speech-poc/app && git rev-parse HEAD && npm ci --no-audit --no-fund && npm run check && npm test && npm run build'
```

La última orden debe terminar con las comprobaciones de tipos, las 23 pruebas y la compilación correctas. Anota el commit mostrado por `git rev-parse HEAD` para identificar la revisión instalada.

### Crear la configuración privada

En la **terminal de la VM**, comprueba primero si ya existe el archivo.

```sh
sudo test -e /opt/speech-poc/app/.env && echo EXISTE || echo NUEVO
```

Si aparece `EXISTE`, revisa con el operador la configuración de esa instalación. Si aparece `NUEVO`, abre el editor como propietario de la aplicación.

```sh
sudo -u speechpoc sh -c 'umask 077; vi /opt/speech-poc/app/.env'
```

Pulsa `i` para escribir y pega estos dos campos. Sustituye el marcador por el OCID del compartimento autorizado, que copiaste en el paso 5.

```dotenv
OCI_REGION=sa-bogota-1
OCI_COMPARTMENT_ID=REEMPLAZAR_CON_OCID_DEL_COMPARTIMENTO
```

Pulsa `Esc`, escribe `:wq` y pulsa `Enter` para guardar y salir. Puedes salir descartando la edición con `Esc`, `:q!` y `Enter`.

Establece los permisos y comprueba los metadatos del archivo.

```sh
sudo chmod 600 /opt/speech-poc/app/.env
sudo stat -c '%a %U:%G' /opt/speech-poc/app/.env
sudo -u speechpoc git -C /opt/speech-poc/app check-ignore .env
```

Se espera `600 speechpoc:speechpoc` y `.env` como ruta ignorada. Consulta los campos admitidos y los errores de configuración en la [guía de .env](01_credenciales.md).

### Mantener la aplicación activa

En la **terminal de la VM**, prepara el servicio después de crear el `.env`. El servicio mantendrá la aplicación activa y la iniciará al arrancar la VM. Comprueba si ya hay una definición.

```sh
sudo test -e /etc/systemd/system/speech-poc.service && echo EXISTE || echo NUEVO
```

Si aparece `EXISTE`, comprueba que la unidad incluya la ruta de escritura del glosario descrita abajo antes de continuar en [volver a usar la instalación](#volver-a-usar-la-instalación). Si aparece `NUEVO`, crea la unidad con el ejemplo.

Para publicar glosarios, prepara el directorio privado junto a la app. Si la unidad ya existe, agrega `ReadWritePaths=/opt/speech-poc/.secrets` a su sección `[Service]` y recarga la configuración de systemd antes de reiniciar.

```sh
sudo install -d -m 0700 -o speechpoc -g speechpoc /opt/speech-poc/.secrets
```

```sh
sudo vi /etc/systemd/system/speech-poc.service
```

Pulsa `i`, pega el contenido siguiente y guarda con `Esc`, `:wq` y `Enter`.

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
ReadWritePaths=/opt/speech-poc/.secrets

[Install]
WantedBy=multi-user.target
```

Activa el servicio y comprueba que escuche en la dirección local prevista. Ejecuta estas órdenes en la **terminal de la VM**.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now speech-poc.service
systemctl is-active speech-poc.service
ss -ltn 'sport = :8000'
```

Se espera `active` y una escucha en `127.0.0.1:8000`. Comprueba después que la página responda.

```sh
curl --fail --silent --output /dev/null --write-out 'HTTP %{http_code}\n' http://127.0.0.1:8000/
```

Se espera `HTTP 200`. Esta comprobación confirma que el servidor entrega la página. La prueba de dictado del paso 7 comprueba el flujo con Speech. La unidad y su arranque están descritos en la referencia de systemd. [Unidades de servicio](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html).

## Paso 7: túnel y pruebas

En una **segunda terminal del Mac**, define `IP_VM` y `CLAVE_SSH` con los mismos valores privados usados para entrar por SSH. Cada ventana de terminal necesita sus propias variables. Abre el túnel con el mismo puerto local y remoto.

```sh
IP_VM='REEMPLAZAR_CON_IP_PUBLICA_VM'
CLAVE_SSH="$HOME/.ssh/clave-poc.key"
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8000:127.0.0.1:8000 -i "$CLAVE_SSH" "opc@$IP_VM"
```

El túnel queda activo con la terminal ocupada y normalmente sin mensajes. Si falla, SSH mostrará un error. Un alias SSH previamente configurado puede sustituir la clave y la dirección del comando. El acceso por Bastion requiere el comando de su sesión y las rutas que prepare el administrador. [Opciones de conexión a Compute](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/accessinginstance.htm).

Mantener esa terminal abierta mientras se utiliza la aplicación. Detener el túnel con `Ctrl+C` al terminar. El puerto local 8000 debe estar disponible antes de abrir el túnel.

En el **navegador de dictado del Mac**, abre `http://127.0.0.1:8000` y sigue la [prueba manual](02_prueba_manual.md). Al iniciar el dictado, el backend solicita la sesión de Speech. La prueba termina cuando puedes hablar, ver el texto y detener la captura.

Resultado esperado: comprobaciones separadas de configuración, identidad, autorización y dictado. Una página abierta no demuestra acceso a Speech; un token obtenido no demuestra transcripción.

## Volver a usar la instalación

Con la VM en **Running**, entra por SSH desde el Mac siguiendo el paso 6. En la **terminal de la VM**, comprueba el servicio.

```sh
systemctl is-active speech-poc.service
```

Si muestra `active`, abre el túnel del paso 7 y utiliza la aplicación. Si muestra `inactive`, inicia el servicio y comprueba su estado de nuevo.

```sh
sudo systemctl start speech-poc.service
systemctl is-active speech-poc.service
```

Para aplicar un cambio de configuración realizado por el operador, detén primero cualquier dictado activo y reinicia el servicio.

```sh
sudo systemctl restart speech-poc.service
systemctl is-active speech-poc.service
```

Para detener la aplicación temporalmente, usa `sudo systemctl stop speech-poc.service`. Para detenerla y desactivar el arranque automático, usa `sudo systemctl disable --now speech-poc.service`. Estas órdenes se ejecutan en la **terminal de la VM**. El servicio mantiene ocupado el puerto de la aplicación mientras está activo.

## Diagnóstico, cierre y siguiente paso

| Situación | Revisar antes de cambiar permisos |
| --- | --- |
| SSH agota el tiempo de conexión | En OCI, comprueba Running, IPv4 pública y subred. En el Mac, revisa si cambió tu IPv4 de salida y actualiza el origen autorizado /32 de la regla TCP 22 |
| SSH muestra Permission denied (publickey) | En el Mac, confirma usuario opc, ruta a la clave privada descargada y permisos 600. En OCI, revisa que la VM tenga la pública correspondiente |
| El servicio muestra failed | En la VM, revisa el mensaje local con sudo journalctl -u speech-poc.service -n 20 --no-pager. Comprueba ruta de Node, compilación, propietario y permisos de .env. Comparte solo el error sanitizado |
| La página no carga | En la VM, comprueba servicio active y HTTP 200 como en el paso 6. Después revisa el túnel del Mac y la dirección http://127.0.0.1:8000 |
| Identidad no disponible | Ejecución real en OCI Compute, metadata accesible y reloj del sistema |
| Speech rechaza autorización | Regla de instancia, grupo, política, compartimento y propagación |
| WSS no conecta | Salida del navegador, proxy corporativo y endpoint regional |
| No hay audio | Permiso del navegador, dispositivo y contexto localhost |

Registrar solo éxito o código de error sanitizado. Al terminar, el operador revisará qué recursos se pueden apagar o retirar, incluida la política de prueba y el almacenamiento que siga facturando.

Para una instalación nueva, empieza por el paso 1 de esta guía. Si la instalación ya está preparada, comprueba el servicio, abre el túnel del paso 7 y sigue la [prueba de dictado](02_prueba_manual.md).
