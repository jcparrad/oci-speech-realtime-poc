# Publicar cambios en el repositorio existente

El [repositorio](https://github.com/jcparrad/oci-speech-realtime-poc) ya es público. Esta guía se refiere a publicar una rama revisada, no a crear otro remoto ni a desplegar la aplicación. El mantenedor autoriza por separado commits, push y PR.

## Verificar raíz y rama

Desde `oci-speech-realtime-poc/`, confirmar que la raíz Git es el subrepositorio independiente:

```sh
git rev-parse --show-toplevel
git remote -v
git status --short --branch
```

Trabajar en `feature/instance-principal`; no publicar el proyecto privado contenedor ni reconfigurar el remoto. Antes del commit revisar los archivos individuales y el índice. La plantilla `.env.example` conserva placeholders; no se versionan datos del despliegue. Seguir la [revisión de seguridad](11_revision_publicacion_segura.md), incluido historial y contenido ya público.

## Revisar y publicar solo con autorización

Comprobar tipos, pruebas, build, escaneo, enlaces y paquete por lista permitida. Confirmar que el autor y el correo del commit sean deliberadamente públicos. No usar force push ni incluir archivos ignorados. El responsable puede activar el [hook local](../scripts/pre-commit) siguiendo [Contribuir](../CONTRIBUTING.md).

Después de autorizar el push, publicar únicamente la rama revisada; no main ni todas las referencias. Autenticarse por el mecanismo habitual de GitHub sin añadir credenciales al proyecto. Un rechazo de push protection se resuelve, no se elude. Crear el PR solo con autorización, indicando cambio de despliegue, validación local y pruebas OCI aún no realizadas.

## Comprobar el remoto y entregar

El mantenedor comprueba CI, reportes privados, secret scanning, push protection y alertas según [colaboración](06_colaboracion_y_ci.md). Una ejecución local correcta no demuestra que Actions haya pasado ni que esos controles estén habilitados.

Compartir URL y revisión exacta junto a [instalación](03_entrega_companero.md). Publicar código no crea una instancia, no concede permisos IAM ni despliega un servidor. Cada entorno requiere su propia preparación. No usar GitHub Pages como sustituto del backend Node.

## Referencias

- [GitHub: datos sensibles y prevención](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).
- [GitHub: seguridad del repositorio](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-security-and-analysis-settings-for-your-repository).
