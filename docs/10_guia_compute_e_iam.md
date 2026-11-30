# Preparación guiada de Compute e IAM

Estado: guía para la preparación posterior del entorno. La rama implementa Instance Principal, pero aún no se ha probado en Compute. No crea recursos ni acredita acceso al tenant. Todos los nombres son ejemplos genéricos; sustituir los placeholders solo en la consola o configuración privada, nunca en Git.

## Cómo trabajaremos

El usuario realiza cada configuración de OCI. El agente explicará un paso por vez y analizará el resultado antes de avanzar. Basta compartir el estado o un error sanitizado; no enviar claves privadas, tokens, archivos de configuración, capturas completas ni OCID reales al repositorio.

El agente hará las pruebas autorizadas desde Compute cuando se acuerden acceso y comandos. La prueba con micrófono la hará el usuario desde su navegador con contenido ficticio. Las configuraciones de esta guía no se han ejecutado.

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

## Paso 3: crear la máquina

En **Compute → Instances → Create instance**, elegir el compartimento anterior, un nombre genérico como `speech-poc-vm`, imagen Linux soportada y actualizada, y una VM pequeña compatible con Node.js 24.x. Como punto de partida de esta PoC, evaluar 1 OCPU y 4 GB de memoria si la forma permite esos valores; es una propuesta inicial, no una medida de capacidad. El reconocimiento lo realiza Speech, no requiere GPU local.

Seleccionar la VCN, subred y NSG acordados. Cargar únicamente la clave SSH **pública** preparada por el usuario. Mantener la privada fuera del repositorio y del chat. No introducir secretos en nombres, etiquetas, user-data ni capturas. Revisar el precio estimado de la consola, disco, red, NAT y Speech antes de crear; no asumir gratuidad ni disponibilidad de una forma.

Resultado esperado: instancia en **Running**, acceso SSH del operador disponible y OCID de instancia anotado en privado. Seguir los detalles vigentes de [Creating an Instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/launchinginstance.htm).

## Paso 4: crear el grupo dinámico

En **Identity & Security**, localizar **Dynamic groups**; según el tipo de IAM puede estar dentro del dominio de identidad correspondiente. Crear `speech-poc-dg` usando una única instancia como miembro, no todas las máquinas del compartimento.

Regla de ejemplo, que el usuario completa con el OCID real de la instancia:

```text
instance.id = '<OCID_INSTANCIA>'
```

Es un **grupo dinámico de recursos**, no un grupo de usuarios. Resultado esperado: grupo creado con la regla revisada. Fuente: [reglas de pertenencia](https://docs.oracle.com/en-us/iaas/Content/Identity/dynamicgroups/Writing_Matching_Rules_to_Define_Dynamic_Groups.htm).

## Paso 5: conceder acceso a Speech

El administrador crea la política en un ámbito que pueda conceder permisos sobre el compartimento destino. Copiar únicamente tras sustituir los placeholders en la consola:

```text
Allow dynamic-group id <OCID_GRUPO_DINAMICO> to manage ai-service-speech-family in compartment id <OCID_COMPARTIMENTO_SPEECH>
```

Es una **política candidata amplia dentro de Speech y de un compartimento**, no el permiso mínimo exacto certificado. La documentación oficial admite sujetos dynamic-group y el agregado `ai-service-speech-family`, pero su tabla no identifica específicamente `CreateRealtimeSessionToken`. Se verificará el resultado en la prueba autorizada; no ampliar a toda la tenancy si falla. No añadir `manage all-resources`, `any-user` ni permisos de Object Storage a este flujo en vivo. Referencia: [About Speech Policies](https://docs.oracle.com/en-us/iaas/Content/speech/using/policies.htm).

El OCID de compartimento configurado en la app deberá ser el autorizado por la política. Si la regla de pertenencia se modifica, Oracle indica prever aproximadamente una hora para que tenga efecto; no prometer propagación inmediata. [Actualización de grupos dinámicos](https://docs.oracle.com/en-us/iaas/Content/Identity/dynamicgroups/Updating_Dynamic_Groups.htm).

Resultado esperado: política y regla revisadas por el operador; propagación considerada. Si esta amplitud no es aceptable, detener la preparación y confirmar con Oracle el permiso más restrictivo antes de probar.

## Paso 6: preparar sistema y revisión de código

El operador actualiza el sistema y prepara Node.js 24.x, npm y Git por el procedimiento aprobado para la imagen. Usar una cuenta de aplicación sin sudo para ejecutar Node; reservar privilegios administrativos para instalación y mantenimiento. Limitar quién puede entrar a la VM.

Para probar esta rama, se acordará la revisión exacta para desplegar. La rama aún es local: un `git clone` del remoto no la tendrá hasta que se autorice su publicación. Alternativa: transferir solo el paquete revisado por lista permitida, sin `.git`, claves, `.env`, logs ni audio. El `.env` se creará en destino con región y compartimento; no con claves personales.

Resultado esperado: versión de Node correcta, revisión identificada, instalación reproducible desde lockfile y app escuchando en `127.0.0.1:8000`. Los comandos de despliegue se concretarán con la imagen y la entrega elegidas; no ejecutar el código anterior esperando Instance Principal.

## Paso 7: túnel y pruebas

Para SSH directo o un alias ya preparado por el operador, mantener el mismo puerto local y remoto:

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8000:127.0.0.1:8000 <ALIAS_SSH_PREPARADO>
```

El usuario abre `http://127.0.0.1:8000`. El alias y la clave privada permanecen en su configuración local. Bastion puede requerir un comando o ProxyCommand adicional obtenido de su sesión; se adaptará cuando se elija esa modalidad. Referencia de acceso: [Connecting to an Instance](https://docs.oracle.com/en-us/iaas/Content/Compute/Tasks/accessinginstance.htm).

El agente verificará desde Compute la app y la obtención del token, sin imprimirlo ni persistirlo. El usuario comprobará micrófono, WSS y dictado ficticio. No usar `curl` que imprima la respuesta del endpoint de sesión, `set -x`, volcados de variables ni trazas detalladas del SDK.

Resultado esperado: comprobaciones separadas de configuración, identidad, autorización y dictado. Una página abierta no demuestra acceso a Speech; un token obtenido no demuestra transcripción.

## Diagnóstico, cierre y siguiente paso

| Situación | Revisar antes de cambiar permisos |
| --- | --- |
| No hay SSH/túnel | Ruta, sesión Bastion, NSG/lista, firewall y servicio SSH |
| Identidad no disponible | Ejecución real en OCI Compute, metadata accesible y reloj del sistema |
| Speech rechaza autorización | Regla de instancia, grupo, política, compartimento y propagación |
| WSS no conecta | Salida del navegador, proxy corporativo y endpoint regional |
| No hay audio | Permiso del navegador, dispositivo y contexto localhost |

Registrar solo éxito o código de error sanitizado. Al terminar, el operador revisará qué recursos se pueden apagar o retirar, incluida la política de prueba y el almacenamiento que siga facturando. El agente cerrará únicamente sus procesos y conexiones de prueba.

El siguiente paso es preparar el entorno tras aceptar la validación local de la rama. Cuando llegue la preparación del tenant, empezaremos juntos por el paso 1 y no se solicitarán todos los datos del entorno por adelantado.
