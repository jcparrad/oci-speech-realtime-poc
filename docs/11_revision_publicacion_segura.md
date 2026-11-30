# Revisión del repositorio público y prevención de filtraciones

Revisión inicial de la fase de diseño, el 30 de noviembre de 2026, sobre `ae44b8132e11fe74e1f19cabc24442661181e6f5` y documentación nueva de diseño. El repositorio ya es público. Esta revisión acotada no certifica ausencia absoluta de secretos ni sustituye el seguimiento de alertas.

## Actualización de la implementación

La rama usa ahora exclusivamente Instance Principal; se retiraron la plantilla de config personal y los dos PNG de autorización/recorrido obsoletos, reemplazados por diagramas Mermaid en la guía. Se preservan en el historial. Quedan dos PNG generales sin información de despliegue.

`scripts/revisar_publicacion.py` agrega una guarda acotada de rutas y patrones que solo informa ubicaciones y tipos. Se verificó con rutas y cadenas sintéticas, y se ejecutó sobre entrega e historial disponible sin hallazgos. El job `Public content / no OCI` la ejecutará sin credenciales OCI. El [hook opcional](../scripts/pre-commit) revisa el índice y exige además Gitleaks; no se activó automáticamente ni se sustituyeron hooks del usuario.

El ZIP incluye `.gitignore` en su raíz, además del de la app, para proteger también una carpeta privada hermana al extraer. Se distribuye por lista permitida y los archivos generados quedan ignorados. La versión con Instance Principal se publicó y se integró en `main` mediante la revisión `c0468e1`.

La instalación limpia en Compute, la auditoría npm, las comprobaciones de código y las pruebas reales están registradas en [fuentes y validación](04_fuentes_y_validacion.md). Las secciones de revisión inicial conservan la cobertura y las limitaciones observadas antes de implementar Instance Principal.

## Resultado y cobertura de la revisión inicial

| Superficie | Evidencia local o pública consultada | Resultado |
| --- | --- | --- |
| Git del subrepositorio | 7 commits alcanzables desde las referencias disponibles, tras fetch; 88 blobs históricos; 62 archivos versionados en la base | Gitleaks 8.30.1 sin hallazgos; comprobación complementaria de rutas e identificadores sin candidatos |
| Configuración privada | Solo nombres de rutas versionadas y exclusiones ficticias | No se detectaron `.env` reales, claves o carpetas privadas versionadas; no se abrieron archivos privados locales |
| Imágenes actuales | 4 PNG revisados visualmente | Diagramas genéricos, sin datos identificables del despliegue; la lámina de API key requiere actualización funcional en la implementación |
| Inventario de distribución | Lista explícita de 62 entradas de la base y código del empaquetador | Excluye configuración privada, logs y planes; las guías nuevas se incorporan a la lista en esta entrega |
| API pública de GitHub | Repositorio público, 3 ramas, sin tags, releases ni artefactos de Actions; sin forks reportados en esta consulta | Inventario puntual, no prueba de inexistencia de clones o descargas anteriores |
| PR y textos públicos | 2 PR/entradas de issues, sin comentarios de issues, revisiones ni commits devueltos por sus endpoints | JSON consultado pasado en memoria por Gitleaks con redacción total: sin hallazgos |
| Actions | Metadatos de 11 ejecuciones | Sin hallazgos del escáner en esos metadatos; logs de jobs no revisados |

La documentación nueva y el estado de trabajo seleccionado se comprobaron mediante una copia temporal de los 65 archivos del inventario actualizado: Gitleaks con redacción total terminó sin hallazgos. Los 15 documentos propios no están vacíos, tienen un H1 y sus 63 enlaces locales resuelven. El empaquetador generó un ZIP local verificable por lista permitida de 67 entradas, incluidos sus dos archivos derivados; es evidencia de integridad, no una nueva versión funcional de Instance Principal. El paquete queda ignorado y no se publicó.

La comprobación complementaria recorrió blobs Git de texto buscando OCID largos, fingerprints literales, rutas personales, JWT e IPv4 fuera de las excepciones técnicas; solo produce ubicaciones de candidatos, nunca valores. No detectó candidatos. La revisión visual cubre los cuatro PNG actuales; no es una inspección visual de toda imagen histórica o archivo adjunto remoto.

El análisis es del subrepositorio público, no del proyecto privado contenedor. No se usaron tokens GitHub, sesiones autenticadas, claves ni conexiones a OCI.

## Limitaciones registradas en la revisión inicial

La lista siguiente corresponde al momento de la revisión inicial. La evidencia de validación documenta la instalación, auditoría y prueba funcional realizadas después. Las configuraciones administrativas de seguridad de GitHub requieren su propia revisión por el propietario.

- Logs completos de Actions, cachés, adjuntos externos, referencias eliminadas o no anunciadas y copias de terceros.
- Estado efectivo de secret scanning, push protection, alertas de Dependabot y reglas de protección de ramas: requieren revisión del administrador en GitHub.
- Vulnerabilidades vigentes de dependencias: las auditorías históricas no acreditan las dependencias en esta fecha; se renovarán durante la validación de implementación.
- Funcionamiento de Instance Principal, política, túnel y dictado: aún no implementado o probado.

No se encontró evidencia que requiera revocar una credencial en la cobertura revisada. No se reescribió historial ni se modificó configuración remota. Antes de cualquier push autorizado se repetirá la revisión del índice y del contenido que vaya a publicarse; un resultado limpio hoy no cubre cambios posteriores.

## Reglas para código y documentación públicos

Usar nombres genéricos, placeholders y datos sintéticos. Mantener fuera de Git claves, tokens, `.env`, config personal, OCID e IP reales del despliegue, rutas personales, capturas de consola, relatos, audio y logs. OCID y direcciones no son por sí mismos credenciales, pero revelan detalles que esta PoC no necesita publicar. Los endpoints regionales oficiales y el nombre público del autor/licencia sí son información deliberadamente pública.

Conservar `/_plans/` y las exclusiones antes de introducir archivos locales. Un archivo ya versionado no queda protegido al añadirlo a `.gitignore`; el historial requiere revisión independiente. Preparar archivos individualmente y revisar el índice antes del commit. Distribuir ZIP solo con la lista permitida; no comprimir la carpeta completa ni trasladar el repositorio privado.

Referencias: [ignorar archivos](https://docs.github.com/en/get-started/git-basics/ignoring-files) y [prevenir y retirar datos sensibles](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

## Controles que verificará el administrador de GitHub

En **Settings → Advanced Security** o la sección equivalente de la interfaz, comprobar secret scanning, push protection, dependency graph, Dependabot alerts y code scanning según disponibilidad. No asumir que estén habilitados por ser un repositorio público. La configuración de Dependabot presente en Git no demuestra el estado de sus alertas. Véase [configuración oficial de seguridad](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-security-and-analysis-settings-for-your-repository).

La rama incorpora una comprobación local opcional previa al commit y un job heurístico independiente de OCI; Gitleaks sigue siendo una comprobación local dedicada. El CI seguirá usando datos sintéticos, permisos mínimos y sin secretos del tenant. Revisar cambios en workflows y dependencias; no proporcionar credenciales a código de PR no confiable. La [protección de push](https://docs.github.com/en/code-security/concepts/secret-security/push-protection) cubre patrones soportados, no toda información confidencial: conservar revisión humana de imágenes, texto y artefactos.

## Cómo repetir el escaneo sin abrir configuración privada

Con Gitleaks instalado, desde la raíz del subrepositorio:

```sh
gitleaks git --log-opts=--all --redact=100 --no-banner --log-level error --ignore-gitleaks-allow .
```

Ese comando revisa el historial Git disponible, no todos los archivos privados de la carpeta. No ejecutar un escaneo recursivo indiscriminado sobre `.secrets`, el hogar del usuario o el proyecto contenedor. Para el estado de trabajo, crear una copia temporal únicamente de los archivos de la lista permitida y escanearla con redacción total; no seguir enlaces simbólicos. Para los cambios preparados, revisar también el índice. Los informes locales permanecen ignorados, fuera de paquetes y publicaciones.

Fuente de herramienta y límites: [Gitleaks](https://github.com/gitleaks/gitleaks). Las firmas y heurísticas pueden producir falsos negativos; las imágenes requieren inspección visual y el contenido del cliente requiere revisión editorial.

## Si aparece información sensible

Detener la publicación del hallazgo y comunicar únicamente su ubicación y tipo, sin copiar su valor. Si es una credencial expuesta, el propietario debe revocarla o rotarla primero. Después se acuerda cómo limpiar contenido e historial, referencias, logs o adjuntos afectados. No basta borrar la línea en un commit; no ejecutar force push ni reescritura sin autorización y coordinación. Fuente: [remediar una filtración](https://docs.github.com/en/code-security/tutorials/remediate-leaked-secrets/remediating-a-leaked-secret).

## Siguiente paso

Antes de publicar un cambio, revisar el índice y repetir los controles de contenido e historial que correspondan. El administrador mantiene los controles de seguridad del repositorio. Para preparar otra instalación, seguir la guía de [Compute e IAM](10_guia_compute_e_iam.md).
