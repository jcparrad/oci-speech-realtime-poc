# Resumen de hechos con OCI Generative AI

## Preparar la instalación

En la VM OCI Compute de Bogotá que ejecuta Speech, el operador habilita el resumen mediante `OCI_GENAI_REGION` en el archivo privado `.env` de la app. Usa `us-chicago-1` para acceder al conjunto más amplio de opciones bajo demanda de esta demo, si la región está autorizada y preparada en tu entorno. También se admiten `us-ashburn-1` y `us-phoenix-1`. La app de Speech conserva su región de Bogotá. Consulta la [plantilla](../.env.example) y la [configuración de Compute](10_guia_compute_e_iam.md#paso-6-preparar-sistema-y-revisión-de-código).

| Variable | Uso |
| --- | --- |
| `OCI_GENAI_REGION` | Región GenAI del catálogo y de las llamadas de resumen. Sin esta variable la función queda deshabilitada. |
| `OCI_GENAI_COMPARTMENT_ID` | Compartimento de las llamadas de resumen. Si se omite se usa `OCI_COMPARTMENT_ID`. |
| `OCI_GENAI_COHERE_REASONING_ENDPOINT_ID` | Opcional. OCID de un endpoint dedicado de Command A Reasoning, en la misma región configurada y autorizado para esta instalación. |

El operador confirma que la VM puede acceder por HTTPS al endpoint de inferencia de la región elegida y, mediante su grupo dinámico, tiene permiso `use generative-ai-chat` en el compartimento que corresponda. Para un endpoint dedicado, confirma además su identidad, estado y acceso. Usa Instance Principal para Speech y para Chat y mantén los valores reales fuera del repositorio. [Permisos de Chat](https://docs.oracle.com/en-us/iaas/Content/generative-ai/chat-permissions.htm), [Instance Principal](https://docs.oracle.com/en-us/iaas/Content/Identity/Tasks/callingservicesfrominstances.htm).

Ejemplo de sentencia para el grupo dinámico que incluye la VM. Si se omitió `OCI_GENAI_COMPARTMENT_ID`, usa el compartimento configurado en `OCI_COMPARTMENT_ID`.

```text
Allow dynamic-group id <OCID_GRUPO_DINAMICO> to use generative-ai-chat in compartment id <OCID_COMPARTIMENTO_GENAI>
```

## Elegir el modelo

Al abrir la página, el selector muestra **xAI Grok → Grok 4.20 sin razonamiento** como primera opción y la selecciona por defecto. Puedes cambiar la familia y el modelo antes de generar. El selector ofrece solo las familias y los modelos habilitados para la región y la configuración de la instalación. En Ashburn, la ruta bajo demanda de esta PoC ofrece cinco opciones xAI Grok (4.20 sin razonamiento, 4.7, 4.6, 4.3 y 4.20 con razonamiento) y tres Google Gemini (2.5 Pro, Flash y Flash-Lite). En Chicago se pueden mostrar también modelos de Cohere, Meta Llama y OpenAI gpt-oss. Grok 4.20 Multi-Agent aparecerá cuando su integración por OCI Responses API esté habilitada. Command A Reasoning requiere un endpoint dedicado. Las opciones de procesamiento externo indican si OCI entrega el texto a xAI o Google. [Regiones y modo de servicio](https://docs.oracle.com/en-us/iaas/Content/generative-ai/model-endpoint-regions.htm), [Grok Multi-Agent](https://docs.oracle.com/en-us/iaas/Content/generative-ai/xai-grok-4-20-multi-agent.htm), [tratamiento de datos](https://docs.oracle.com/en-us/iaas/Content/generative-ai/data-handling.htm).

## Prueba manual del usuario

1. Abre el túnel SSH y en el navegador visita la URL local comunicada para el despliegue. En el entorno de integración propuesto se usa el puerto local y remoto `8001`. Ajusta el comando de la [guía del túnel](10_guia_compute_e_iam.md#paso-7-túnel-y-pruebas) al puerto comunicado.
2. Dicta un relato ficticio. Puedes usar «El martes por la tarde vi una bicicleta azul junto al parque. No vi quién se la llevó. Una vecina me dijo que el dueño se llamaba Esteban, pero yo no lo conozco». Pulsa **Detener** y espera el texto final.
3. Con **Grok 4.20 sin razonamiento** seleccionado, pulsa **Generar resumen**. La app espera hasta 90 segundos a que OCI devuelva el borrador. Revisa que el borrador sea breve, que la persona siga sin haber visto quién se llevó la bicicleta y que el nombre de Esteban se atribuya a la vecina. El modelo aparece junto al borrador.
4. Cambia de familia y verifica que la lista de modelos cambie. Prueba otra opción habilitada con el mismo relato. Pulsa **Limpiar** antes de pasar a otra declaración. El resumen abarca todo el texto final acumulado desde el último «Limpiar».
5. Si Speech deja un fragmento en gris después de detener, comprueba que el botón esté habilitado cuando ya exista texto confirmado y que el aviso indique que el resumen dejará fuera ese fragmento. Si solo hay texto provisional o la app avisa que el audio se interrumpió, vuelve a dictar después de limpiar. Si falla el modelo, verifica que conservas la transcripción y puedes reintentar cuando corresponda.

## Diagnóstico de una generación fallida

Copia la referencia que aparece debajo del botón **Generar resumen**. El operador puede localizar el intento en el registro de la unidad. Sustituye el marcador solo por la referencia mostrada por la app.

```sh
sudo journalctl -u speech-poc-resumen.service --grep 'REFERENCIA_DE_LA_APP' --no-pager
```

El evento `summary_failed` registra la región, modelo, duración, estado HTTP y el código y la referencia de OCI cuando están disponibles. El diagnóstico omite la declaración, el prompt, el resultado y el cuerpo crudo del error. Un `404 NotAuthorizedOrNotFound` agrupa problemas de acceso y de recurso no encontrado. Confirma que el grupo dinámico incluya la VM, que tenga `use generative-ai-chat` en el compartimento efectivo y que el modelo esté habilitado en la región. [Errores de la API de OCI](https://docs.oracle.com/en-us/iaas/Content/API/References/apierrors.htm).

## Operación y reversión

Despliega una revisión identificada por SHA y usa `npm ci` con Node.js 24. En integración, emplea el puerto de loopback asignado y una unidad separada si hay otra demo activa. Conserva la última revisión operativa y su configuración privada para volver a arrancarla si el candidato falla. Puedes desactivar el resumen quitando las variables opcionales de GenAI y reiniciando el servicio. La prueba de acceso HTTP comprueba el arranque. La verificación de inferencia y micrófono corresponde a la prueba manual del usuario.

La app envía el texto final cuando pulsas **Generar resumen** y mantiene el borrador en memoria. El audio sigue el flujo directo entre el navegador y OCI Speech. Usa exclusivamente contenido ficticio en esta demostración.
