# PoC de OCI Speech realtime con Instance Principal

Dictado con resultados parciales, finales y puntuación automática, usando Oracle ASR en Bogotá. **El backend de esta rama se ejecuta exclusivamente en OCI Compute con Instance Principal.** No usa API keys personales ni incorpora SSO.

## Cómo funciona

El navegador abre la interfaz mediante un túnel SSH al backend en Compute. Al iniciar el dictado, el backend obtiene un token temporal de Speech con la identidad de la instancia. El navegador envía el audio directamente a OCI por WSS y recibe texto. La app no guarda automáticamente audio ni transcripción.

- [Endpoint, sesiones y token, con diagramas](docs/08_endpoint_sesiones_y_token.md).
- [Diseño de Instance Principal](docs/09_diseno_instance_principal.md).
- [Preparación guiada de Compute, red, grupo dinámico y políticas IAM](docs/10_guia_compute_e_iam.md).

## Preparar y ejecutar

Primero sigue la guía de Compute. Necesitas una instancia autorizada en `sa-bogota-1`, Node.js 24.x, npm y una revisión aprobada de **esta rama**. La rama local no estará disponible en GitHub hasta publicar sus cambios; el `main` anterior tiene otra autenticación. El código público no incluye configuración del tenant.

Desde la raíz de la app en Compute:

```sh
npm ci
npm run check
npm test
npm run build
```

Prepara manualmente `.env` con solo región y compartimento siguiendo [configuración](docs/01_credenciales.md). No sobrescribas ni reutilices un `.env` anterior con campos de API key. Después:

```sh
npm start
```

En el equipo del participante, con el alias SSH preparado según la guía:

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:8000:127.0.0.1:8000 <ALIAS_SSH_PREPARADO>
```

Abre **http://127.0.0.1:8000** en Chrome o Edge, pulsa **Iniciar dictado**, permite el micrófono y espera **Escuchando**. Usa contenido ficticio y revisa el texto al detener. El túnel no transporta el audio: el navegador necesita salida WSS directa a Speech.

El servidor escucha solo en loopback. Abrir la página no obtiene un token ni confirma acceso OCI. La identidad de instancia se inicializa al solicitar la sesión. Detén tu servidor y el túnel con `Ctrl+C` en sus terminales.

## Validación y ayuda

Los tests automatizados usan datos sintéticos y no contactan OCI. El backend real requiere Compute; no hay modo local alternativo de autenticación. El acceso real mediante Instance Principal y el dictado desde este despliegue aún no se han probado. Consulta [fuentes y validación](docs/04_fuentes_y_validacion.md).

- [Prueba manual y errores frecuentes](docs/02_prueba_manual.md).
- [Instalación para otro participante](docs/03_entrega_companero.md).
- [Revisión de seguridad del repositorio público](docs/11_revision_publicacion_segura.md).
- [Contribuir](CONTRIBUTING.md) y [reportar una vulnerabilidad](SECURITY.md).

Licencia [MIT](LICENSE) · Juan Parra. Las dependencias conservan sus [avisos de terceros](THIRD_PARTY_NOTICES.md).
