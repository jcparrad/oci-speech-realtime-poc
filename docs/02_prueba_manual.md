# Prueba manual de dictado con OCI Speech

El participante realiza esta prueba desde el navegador de su equipo, con el backend activo en Compute y acceso por túnel SSH. Los pasos permiten comprobar el dictado en cada instalación. La confirmación funcional del despliegue de referencia está registrada en la [evidencia de validación](04_fuentes_y_validacion.md).

## Preparación

1. Para una instalación nueva, sigue la [guía de Compute e IAM](10_guia_compute_e_iam.md). Para una instalación existente, sigue [volver a usar la instalación](10_guia_compute_e_iam.md#volver-a-usar-la-instalación). En ambos casos debe quedar activo el servicio de la aplicación en la VM.
2. En la **terminal del Mac**, abre el [túnel SSH](10_guia_compute_e_iam.md#paso-7-túnel-y-pruebas) y mantén esa terminal abierta. Usa el mismo puerto local y remoto.
3. Abre o recarga `http://127.0.0.1:8000`. Comprueba que muestra **Dictado con OCI**, Bogotá, Oracle ASR, español y puntuación automática. La vista debe permanecer vacía hasta recibir resultados de lo que dictes. La configuración visible todavía no confirma una sesión conectada.
4. Si ves una interfaz antigua o texto prefabricado sin hablar, revisa la terminal, la carpeta y el puerto: no estás usando la instancia actualizada. No continúes esa prueba.

La app usa el compartimento de `.env`; no lo cambia desde la interfaz. El token se solicita al pulsar **Iniciar dictado**, no al abrir la página. Esta prueba consume servicios OCI; no se presupone gratuidad.

## Hablar por el micrófono

Pulsa **Iniciar dictado**, permite el micrófono y espera **Escuchando**. Di una frase nueva elegida por ti para comprobar que aparece lo que acabas de pronunciar. Después puedes leer a ritmo natural, con pausas, este texto de referencia ficticio:

> Buenos días. Vamos a organizar una reunión de trabajo. Será el martes, a las diez de la mañana, en la sala Central. Revisaremos tres propuestas y elegiremos la fecha de la próxima sesión. Deseo revisar el texto antes de terminar.

No dictes los nombres de los signos: la puntuación es automática. No se exige que produzca exactamente las comas o puntos del ejemplo. Compara lo reconocido con lo pronunciado; revisa con atención negaciones, fechas y números. El idioma inicial es `es-ES`; esta PoC no acredita precisión específica para español colombiano.

## Qué observar

| Paso | Resultado esperado |
| --- | --- |
| Hablar una frase | Aparece texto provisional mientras dictas |
| Continuar la misma frase | Se actualiza el provisional sin repetir cada versión en el consolidado |
| Hacer una pausa natural | Se recibe un segmento final y se conserva lo consolidado |
| Dictar varias frases | Se observan signos automáticos en los resultados que genere OCI |
| Pulsar **Detener** al acabar | Se libera la captura, se solicita final y la app espera resultados antes de cerrar |
| Revisar el final | Se conserva el último fragmento recibido; si no hay confirmación adicional, aparece una advertencia |
| Abrir eventos | Se ven los últimos 60 resultados saneados; no mensajes de autenticación |
| Pulsar **Limpiar** en espera | Se vacían texto y eventos de esta vista |

El silencio final se configura en 1.000 ms; no es una garantía de latencia. Después de **Detener**, la espera adicional de cinco segundos tampoco garantiza que todo el audio haya sido reconocido. Revisa el último fragmento. Si queda provisional sin confirmar, la app pide revisarlo y limpiar antes de iniciar otra prueba. No se guarda ni recupera audio.

## Comprobaciones manuales adicionales

Estas comprobaciones son opcionales y corresponden al participante:

- **Micrófono denegado:** deniega el permiso y comprueba que aparece un mensaje para habilitarlo. Después restáuralo en el navegador según sus controles normales.
- **Cancelación:** mientras se prepara una sesión, pulsa **Detener**. Si habías dejado un diálogo de micrófono abierto, ciérralo; al resolverlo la app debe liberar cualquier stream tardío.
- **Conexión interrumpida:** si ocurre un corte de red durante una prueba, comprueba que se detiene la captura y se conserva el texto recibido. No se reenvía audio automáticamente. No necesitas cambiar la red corporativa para provocar este caso.
- **Nueva sesión:** tras un cierre confirmado, vuelve a iniciar; debe conservar el texto final anterior y añadir los nuevos fragmentos una sola vez. La sesión tiene un límite local de cinco minutos.

## Errores frecuentes

| Mensaje o síntoma | Acción del participante |
| --- | --- |
| No se encuentra .env o se rechazan campos | Sigue el formato de dos campos y permisos 600 de la guía; no reutilices el perfil anterior |
| No se obtuvo identidad de instancia | Ejecuta el backend en Compute; revisa acceso a metadata, red y reloj |
| Instancia en región distinta | Esta edición requiere Compute en Bogotá, igual que Speech |
| No hay micrófono o no se permite | Revisa el dispositivo y permisos de navegador/OS |
| No admite 16 kHz o AudioWorklet | Prueba Chrome o Edge actuales; no envíes otro formato al mismo endpoint |
| OCI rechaza autorización | Revisa grupo dinámico, política, compartimento y propagación con el administrador |
| Falla el WebSocket | Revisa proxy, firewall y acceso WSS a la región Bogotá; no desactives controles corporativos |
| Esperar cinco segundos para otra sesión | Espera el intervalo antes de pulsar de nuevo |
| SSH indica que el puerto local está ocupado | En el Mac, comprueba si ya tienes un túnel abierto y úsalo o cierra esa terminal antes de abrir otro. La instalación con servicio utiliza 8000 en ambos extremos |
| Cierre sin confirmación final | Revisa el último texto; no lo interpretes como garantía de pérdida ni de recepción completa |

Usa localhost o `127.0.0.1`, no un archivo `file://` ni una dirección HTTP remota para abrir la app. El micrófono necesita un contexto permitido por el navegador; consulta la [referencia de getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

## Evidencia que puedes compartir

Indica modo, versión de Node, navegador/OS, paso que falló y mensaje saneado. Si comparas precisión, anota qué pronunciaste y qué apareció, usando el texto ficticio. No atribuyas un porcentaje de exactitud a los valores de confianza del modelo.

Comparte únicamente revisión, paso, mensaje sanitizado y observaciones sobre contenido ficticio. Si compartes eventos de transcripción, revisa antes su texto porque contienen lo dictado. Al terminar, pulsa **Detener** en la aplicación y cierra el túnel con `Ctrl+C` en su terminal del Mac. El operador decide cuándo [detener el servicio de la VM](10_guia_compute_e_iam.md#volver-a-usar-la-instalación).

Los [resultados de validación local](04_fuentes_y_validacion.md) identifican las comprobaciones ya ejecutadas y los límites de revisión visual, Windows y acceso real.

## Comparar con un glosario

En la demo conectada a Compute, escribe una palabra o frase por línea en **Glosario**. Usa `SPOA`, `hurto calificado` y `Quibdó` como lista de prueba. Pulsa **Publicar glosario** y espera que la interfaz confirme su disponibilidad. La aplicación publica el vocabulario mediante Instance Principal y habilita **Usar glosario** cuando OCI devuelve la revisión activa.

**La publicación puede tardar.** Si aparece **OCI está preparando el glosario**, la solicitud está en curso. La demo consulta el estado automáticamente y deshabilita **Publicar glosario** mientras espera. Deja abierta la página hasta que muestre **Glosario disponible** o un mensaje de error. Si ya había un glosario activo, puedes seguir usándolo mientras OCI prepara la nueva versión.

1. Deja **Usar glosario** apagado e inicia el dictado. Di «Radiqué en el SPOA una denuncia por hurto calificado en Quibdó». Detén el dictado y copia el texto final.
2. Pulsa **Limpiar**, activa **Usar glosario** y abre otra sesión. Repite la misma frase con el mismo micrófono y en las mismas condiciones.
3. Anota si arrancaron las dos sesiones y cómo aparecen los tres términos en cada transcripción. Registra ambos textos aunque coincidan.

Si falla la publicación, revisa el mensaje de la demo y la autorización de Instance Principal para crear y consultar personalizaciones de Speech en el compartimento. Si falla el inicio del dictado con glosario, registra el mensaje de sesión. Comparte solo el texto ficticio y el error saneado.
