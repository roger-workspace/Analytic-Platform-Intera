# Google Analytics 4 con actualización diaria

## Google Cloud y Vercel

1. Habilita [Google Analytics Data API](https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com) en el proyecto de la aplicación.
2. En Google Auth Platform, configura el nombre y los correos de soporte. Solicita únicamente el permiso de lectura `https://www.googleapis.com/auth/analytics.readonly`. Configura la audiencia interna si corresponde. Si es externa y está en pruebas, incluye la cuenta autorizada como usuario de prueba. Google [limita a siete días](https://developers.google.com/identity/protocols/oauth2#expiration) la renovación de este permiso para esa modalidad. Para uso estable, completa los requisitos que Google indique para producción y vuelve a conectar.
3. En **Clientes**, crea un cliente OAuth de tipo aplicación web. Registra como URI de redirección exacta `https://analytic-platform-intera.vercel.app/api/ga4/callback` para la web de INTERA. Una instalación con otro dominio utiliza su propio `LIVE_APP_ORIGIN` seguido de `/api/ga4/callback`.
4. Configura `LIVE_GOOGLE_CLIENT_ID` y `LIVE_GOOGLE_CLIENT_SECRET` en Vercel para producción antes del despliegue. Mantén el secreto en almacenamiento protegido. No lo compartas por chat, en capturas o en el repositorio. Conserva los valores de la infraestructura [de sincronización](integraciones.md) y la clave de cifrado independiente `LIVE_CREDENTIAL_KEY`. Los cambios de variables se aplican al desplegar.

## Base de datos

Para una instalación nueva aplica las migraciones generales hasta `007_ga4.sql`. Instala la infraestructura opcional hasta `optional/003_scheduler.sql` y después `optional/004_ga4_scheduler.sql` con el propietario de la base. Registra las migraciones en la misma transacción. La segunda amplía la función de la tarea existente de Supabase Cron. No programes otro trabajo. Si el entorno ya está configurado, no repitas las migraciones ni el aprovisionamiento inicial.

El administrador aprovisiona los identificadores numéricos de las propiedades autorizadas, los dominios y el orden en `integration_setup.ga4_catalog`. Los usuarios del espacio ven estos nombres. Cada usuario debe autorizar sus propias lecturas. El permiso de Google se guarda cifrado por usuario y propiedad, y el rol web no puede leer la credencial guardada. El rol de sincronización procesa las autorizaciones activas.

## Uso

- En **Integrations → Google Analytics 4** pulsa **Connect both with Google** si la misma cuenta tiene acceso a ambas propiedades. Si las propiedades pertenecen a distintas cuentas, usa **Connect with Google** en cada tarjeta. El conector solicita hasta 90 días y solo guarda propiedades que devuelven un informe válido. Las propiedades deben usar la zona horaria Europe/Madrid. Un día sin fila significa dato ausente.
- Elige el dominio junto al calendario. El panel calcula las sesiones, las comparaciones y los informes de una sola propiedad a la vez. Las reglas y plantillas personales se evalúan sobre la selección actual. La selección de GA4 no filtra otras fuentes.
- La tarea de Supabase comprueba cada 15 minutos si hay trabajo. Desde las 09:00 de Madrid actualiza las sesiones hasta ayer, revisa los siete últimos días ya cargados y conserva hasta 365 días. **Request refresh** solicita una ejecución en el próximo ciclo.
- Si falla una actualización, se mantienen las últimas lecturas. Los fallos temporales se reintentan hasta tres veces por ciclo. Si el permiso caduca o se revoca, pulsa **Reconnect**. **Disconnect** retira de la aplicación el permiso guardado para esa propiedad y oculta sus datos. Para retirar el consentimiento de Google de toda la aplicación, revisa [las conexiones de la cuenta de Google](https://myaccount.google.com/connections).
- Tras el primer despliegue comprueba los datos por dominio con GA4 y verifica la siguiente actualización con el navegador cerrado. Las pruebas locales `npm run test:live` y `npm run test:keys` usan respuestas simuladas.
