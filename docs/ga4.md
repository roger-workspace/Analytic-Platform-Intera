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

## Pasar el cliente de INTERA de Prueba a En producción

Conserva el proyecto de Google Cloud, el cliente OAuth y la URL de retorno actuales. Las dos páginas públicas se sirven sin sesión. El panel sigue protegido. Este cambio no requiere migraciones, nuevas claves, una tarjeta ni volver a ejecutar la carga inicial.

### Antes de publicar

1. Confirma con INTERA la autorización para publicar, el uso del alojamiento contratado y la política del Hub. Revisa la identidad del responsable y el contacto tomados de la [web corporativa](https://www.intera-group.com/legal/privacy-policy), el interés legítimo propuesto, la conservación, el procedimiento de borrado y las garantías de transferencia de los proveedores.
2. Comprueba en [Search Console](https://search.google.com/search-console/) si una cuenta propietaria o editora del proyecto ya es propietaria verificada de la URL `https://analytic-platform-intera.vercel.app/`. Si hace falta verificarla, añade una propiedad de **Prefijo de la URL** con esa dirección y elige **Etiqueta HTML**. En Vercel, en **Settings → Environment Variables**, añade `GOOGLE_SITE_VERIFICATION` a Production con solo el valor de `content` de la etiqueta, sin comillas. Es un identificador público. No uses aquí el secreto OAuth. Si ya hay verificación, omite esta variable.
3. En GitHub Desktop, haz el commit en `main` y pulsa **Push origin**. Espera a que Vercel marque el despliegue de producción como **Ready**. Cada cambio posterior de variables necesita un nuevo despliegue. Comprueba las dos direcciones de abajo en una ventana privada sin iniciar sesión. Si añadiste la etiqueta, pulsa **Verificar** en Search Console y conserva la variable. [Google comprueba la etiqueta en la página de destino de la redirección](https://support.google.com/webmasters/answer/9008080?hl=es), en este caso `/acceso`.
4. Si Google no admite ese subdominio, usa un subdominio propio que INTERA pueda verificar. Coordina primero el cambio de origen en Vercel, el cliente OAuth, las URL públicas y el destino del programador. No intentes verificar todo `vercel.app`.

### Google Auth Platform

- [Información de la marca](https://console.cloud.google.com/auth/branding?project=intera-marketing-hub). Usa **INTERA Marketing Hub**, elige una dirección de asistencia habilitada y revisa el correo de contacto del desarrollador. Guarda los dos enlaces públicos del mismo dominio.
  - Página principal — [https://analytic-platform-intera.vercel.app/about](https://analytic-platform-intera.vercel.app/about)
  - Política de privacidad — [https://analytic-platform-intera.vercel.app/privacy](https://analytic-platform-intera.vercel.app/privacy)
- Revisa los dominios autorizados que muestra Google para estas dos URL y el retorno existente. En [Clientes](https://console.cloud.google.com/auth/clients?project=intera-marketing-hub), conserva como URI de redirección `https://analytic-platform-intera.vercel.app/api/ga4/callback`. La ruta de retorno no pertenece al campo de orígenes de JavaScript.
- [Acceso a los datos](https://console.cloud.google.com/auth/scopes?project=intera-marketing-hub). Para esta conexión de GA4 declara el permiso `https://www.googleapis.com/auth/analytics.readonly`. No añadas escritura ni otros servicios. Si Google pide justificarlo, puedes usar este texto.

> INTERA Marketing Hub reads daily session counts by date for Google Analytics 4 properties selected by an authorized team member. Users compare periods, track goals and export reports. Offline access lets the server update those reports daily while the user is signed out. The app does not change Analytics settings or request individual visitor profiles.

- [Público](https://console.cloud.google.com/auth/audience?project=intera-marketing-hub). Mantén **Usuarios externos**, elige **Publicar app** y revisa el cambio antes de confirmar **En producción**. Se amplía la audiencia del consentimiento de Google. El acceso al Hub sigue limitado a cuentas autorizadas.
- En **Centro de verificación**, completa los requisitos que muestre Google para [la marca](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification?hl=es) y [los permisos](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification?hl=es). Si se pide un vídeo, muestra la página pública, el consentimiento, la selección de propiedad y el uso de sesiones en el panel con datos autorizados para la demostración. Evita grabar contraseñas, secretos o códigos de retorno. Publicar y obtener la verificación son pasos distintos.

### Renovar y comprobar las dos propiedades

1. Cuando Google muestre **En producción** y permita el acceso, vuelve a [Integrations](https://analytic-platform-intera.vercel.app/?view=integrations) con el usuario propietario de las conexiones. Pulsa **Reconnect** para cada propiedad por separado. Autoriza con la cuenta de Google que tenga acceso a cada una. No hace falta desconectar ni borrar el historial.
2. Comprueba que cada tarjeta indica una fecha de actualización y una próxima ejecución. Abre **View analytics** en ambas y compara sesiones con GA4 para el mismo intervalo completo y la misma zona horaria. El día más reciente puede variar según la propiedad.
3. Cierra la aplicación. Tras la siguiente ejecución de las 09:00 de Madrid y un ciclo de 15 minutos, comprueba que avanzan **Updated** y **Next update** en ambas tarjetas. La fecha hasta la que hay datos puede tardar en cambiar. Para una prueba anticipada, pulsa **Request refresh** y espera un ciclo. Repite la comprobación pasado el séptimo día.
4. Si Google sigue en pruebas al vencer el permiso, vuelve a autorizar para reanudar las actualizaciones. [En producción se elimina el límite de siete días de las pruebas, pero Google puede invalidar una autorización](https://developers.google.com/identity/protocols/oauth2#expiration). Revisa permisos y usa **Reconnect** si caduca o se revoca.
