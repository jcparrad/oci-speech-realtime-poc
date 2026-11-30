# Instalación para otro participante

La entrega contiene código y plantillas genéricas. El backend de esta rama requiere OCI Compute con Instance Principal. No se comparte config personal, claves privadas ni tokens. El participante puede usar un Compute propio preparado con la guía o un túnel a la instancia de prueba cuyo operador le haya autorizado acceso. No incorpora SSO.

## Obtener la revisión correcta

El mantenedor identifica una revisión aprobada de `main`, donde está integrada la versión con Instance Principal. Se puede clonar esa rama del repositorio público o utilizar un ZIP selectivo revisado. Registrar el commit elegido para reproducir la instalación.

El paquete coloca `package.json` directamente en la raíz de la app. Con Node 24.x y npm, ejecutar allí:

```sh
npm ci
npm run check
npm test
npm run build
```

Estos pasos son locales y no necesitan acceso OCI. `npm ci` reemplaza las dependencias instaladas en esa copia mediante el lockfile. Python 3.9 o superior se utiliza solo para comprobaciones de publicación y empaquetado, no para el backend.

## Preparar el dictado

El operador prepara Compute, red, grupo dinámico y política con la [guía](10_guia_compute_e_iam.md), completa el [`.env` de dos campos](01_credenciales.md) en destino y ejecuta `npm start`. El participante abre un túnel SSH autorizado con el mismo puerto en ambos extremos y sigue la [prueba manual](02_prueba_manual.md). Su navegador requiere micrófono, AudioWorklet y salida WSS hacia Speech.

No abras la interfaz por HTTP a una IP remota ni abras su puerto al público. El código público no concede acceso a un tenant. Cada operador configura su instancia y cada participante usa su acceso SSH aprobado; no distribuir una misma clave privada.

## Distribuir de forma selectiva

Desde la raíz, el mantenedor ejecuta `python3 scripts/empaquetar.py`. La lista está en `config/archivos_distribucion.json`; no comprimir toda la carpeta. El ZIP, inventario y SHA-256 quedan en `distribucion_local/`, ignorada. Un hash permite comprobar integridad frente a una referencia confiable; no autentica al remitente por sí solo.

Antes de compartir, seguir la [revisión de seguridad](11_revision_publicacion_segura.md), comprobar historial y el estado de trabajo permitido. La entrega contiene código y plantillas genéricas. La [evidencia de validación](04_fuentes_y_validacion.md) registra las pruebas locales, la sesión real desde Compute y el dictado confirmado por el participante. Cada instalación necesita su propia configuración y comprobación de acceso.

## Solicitar ayuda

Comunica revisión, sistema, Node, navegador, paso y error sanitizado. No publiques capturas de red ni valores de configuración. El visor de eventos omite autenticación pero contiene el texto dictado: usa solo contenido ficticio y revísalo antes de compartir.
