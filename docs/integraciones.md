# Integraciones de solo lectura

Estado inicial desactivado. No hay cuentas vinculadas, consentimiento registrado, lectores autorizados ni datos de muestra en esta vista. La sección de demostración sigue en `/?view=integrations`. Sus botones, los CSV y sus informes conservan el funcionamiento anterior. No hay importación automática desde el entorno de demostración.

## Inspección local

Con los servicios locales iniciados, abre [Integraciones](http://127.0.0.1:3000/integraciones) con una sesión de Administración. Si el navegador te lleva al acceso, inicia sesión y vuelve a abrir el enlace. También puedes pulsar **Live data** en la cabecera de la demo. Se puede inspeccionar sin instalar el esquema y sin credenciales de proveedores. Los indicadores y las descargas solo se habilitan cuando hay datos autorizados para el periodo.

En producción la ruta y las descargas requieren un administrador incluido en la lista de lectores. El panel lee las métricas de PostgreSQL. La web puede gestionar autorizaciones si se habilita expresamente. Solo la función de sincronización consulta las métricas de los proveedores.

## Recorrido de los datos

1. Un administrador autorizado provisiona una cuenta por proveedor y los permisos de lectura en el esquema opcional. Se puede deshabilitar una fuente sin perder su histórico.
2. El proceso de sincronización comprueba los permisos, solicita solo agregados, limita la paginación y valida fechas, métricas, cantidades y duplicados. Las respuestas HTTP tienen un límite de 15 segundos por intento. Los errores transitorios se reintentan hasta dos veces. Si el proveedor pide una espera larga, el proceso aplaza la consulta.
3. PostgreSQL registra por fuente y día de ejecución los intentos, intervalo, resultado, fecha, días ausentes y código de error. Las métricas se identifican por proveedor, cuenta, día y métrica. Los cambios de una carga se guardan en una única sentencia atómica. Un bloqueo de sesión evita ejecutar dos veces la misma fuente a la vez.
4. Si hay un error se conserva la última carga válida. Una respuesta vacía no sustituye un histórico. Si se omiten fechas se marca la carga parcial y se mantienen las lecturas anteriores disponibles. Un día nunca observado se muestra como N/A. Un cero comunicado por el proveedor se conserva como cero.
5. La vista y los informes PDF y Excel consultan la misma función y vuelven a verificar la sesión y los permisos. Cada descarga consulta la versión disponible en ese momento. Los gráficos tienen tablas diarias. Las comparaciones utilizan semanas de lunes a domingo o meses naturales y omiten la variación si falta cobertura. Se muestra un aviso en pantalla al caer al menos un 20 % un recuento comparable. No se envían correos ni se ejecutan acciones externas.

## Adaptadores preparados

| Fuente | Métricas | Fechas y revisiones |
| --- | --- | --- |
| [GA4 Data API](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) | Sesiones diarias de una propiedad numérica. Se comprueba Europe/Madrid y se rechazan resultados con muestreo o umbrales de privacidad. | Hasta ayer. Reconsulta siete días anteriores. |
| [Search Console](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) | Clics e impresiones de búsqueda web, con [comprobación de la propiedad](https://developers.google.com/webmaster-tools/v1/sites/get). CTR calculado con sumas de clics e impresiones. | Datos finales en la zona del Pacífico de EE. UU. Se dejan tres días de margen y se revisan diez días. |
| [Brevo Email Campaigns](https://developers.brevo.com/reference/get-email-campaigns) | Envíos y entregas acumulados de campañas enviadas, agrupados por día de envío UTC. Se comprueba la identidad de la cuenta. No representan la actividad ocurrida ese día. | Hasta ayer. Reconsulta catorce días. Los cambios de campañas más antiguas requieren una revisión adicional. |

Se realizan consultas paginadas. En Brevo se solicita un intervalo UTC por día para asociar los acumulados al día de envío sin usar la fecha programada de la campaña. El servicio descarta los campos no necesarios de la respuesta. No se guardan contactos, cuerpos de correo, rutas visitadas ni consultas de búsqueda.

Para ampliar el catálogo, añade un contrato de métricas y sus unidades en `src/server/connectors/live/model.ts`, un adaptador con `verify` y `extract`, la selección de credenciales en el proceso privado, reglas de agregación en `report.ts`, una migración opcional y pruebas sin red. Google Ads, YouTube, LinkedIn y Webflow aún no tienen adaptadores reales. Los webhooks y la distribución de alertas quedan fuera del proceso diario.

## Programador de Supabase y función de Vercel

La tarea `intera-live-sync` comprueba cada 15 minutos si hay una cuenta vinculada con trabajo pendiente. Si no la hay, termina sin tráfico HTTP. Si la hay, envía un POST firmado a `/api/live/sync`. Cada solicitud requiere un identificador de un solo uso, válido durante dos minutos. El programador nunca envía claves de proveedores por HTTP. La función usa el rol de sincronización por sesión, separado del rol web. Tiene un límite de 300 segundos por ejecución.

En una instalación nueva, aplicar las migraciones opcionales 001 y 002 y crear el rol de servicio del apartado siguiente. Habilitar `pg_cron`, `pg_net`, `pgcrypto` y Vault en Supabase antes de aplicar [003_scheduler.sql](../supabase/migrations/optional/003_scheduler.sql). No repetir migraciones instaladas.

- En Vault guardar `intera_sync_origin` con el origen HTTPS sin barra final y `intera_dispatch_key` con 32 bytes aleatorios codificados en 64 caracteres hexadecimales en minúsculas.
- Solo en producción de Vercel configurar `LIVE_DISPATCH_KEY` con esa misma clave, `LIVE_APP_ORIGIN` con ese origen y las variables de la tabla inferior. La función puede reutilizar `DATABASE_CA`. Conservar `LIVE_MANAGEMENT_ENABLED=no` y las tablas de fuentes y lectores vacías hasta obtener autorización. Mantener `LIVE_CREDENTIAL_KEY` independiente de todas las demás claves.
- Una sola vez, como propietario, programar `select cron.schedule('intera-live-sync','*/15 * * * *','select intera_live.dispatch()')`. No ejecutar un segundo programador.
- Tras el despliegue verificar que un POST sin firma devuelve 403. Ejecutar `select intera_live.dispatch(true)` y consultar el estado por ese identificador en `net._http_response` en otra transacción. Un 204 confirma la conexión al rol de servicio sin consultar proveedores. Comprobar también `cron.job_run_details`, que solo describe la ejecución SQL.
- Para pausar, desactivar la tarea en Supabase Cron. Como segunda medida, definir `LIVE_SYNC_ENABLED=no` en producción y volver a desplegar. Pausar la tarea conserva las métricas y no elimina autorizaciones.

## Activación posterior a la autorización de INTERA

Usar una instalación aprobada con cuentas individuales de confianza. Mantener desactivada la lectura real en la demo pública. Renovar antes las credenciales que hayan quedado expuestas. Guardar los secretos en el gestor de cada entorno y excluirlos de los registros y del repositorio.

1. Con las migraciones 001 a 003 de la aplicación ya instaladas, aplicar una sola vez [001_live.sql](../supabase/migrations/optional/001_live.sql) y después [002_managed.sql](../supabase/migrations/optional/002_managed.sql) como propietario. Omitir las que ya estén aplicadas. El instalador normal omite las migraciones opcionales. No ejecutar `npm run online` ni restaurar la demo para este cambio.
2. Crear el usuario de servicio `intera_worker` sin permisos administrativos y concederle el rol `intera_sync` para usar `SET ROLE`. Registrar en `intera_live.readers(user_id)` únicamente los UUID aprobados con rol `admin`. El propietario registra en `intera_live.sources(provider,account)` una cuenta por proveedor, inicialmente con `enabled=false`. Usar `ga4` con el ID numérico de propiedad, `search` con la propiedad exacta de Search Console (incluido `sc-domain:` o el prefijo HTTPS), y `brevo` con el identificador numérico de la cuenta.
3. Para Google, habilitar Analytics Data API y Search Console API y registrar el cliente web con la URI exacta `<LIVE_APP_ORIGIN>/api/live/callback`. Cada autorización solicita acceso de lectura para el proveedor elegido. El estado de OAuth caduca en cinco minutos, se vincula a la sesión y solo se usa una vez. La web utiliza PKCE y guarda el token de renovación cifrado. El proceso privado renueva el token de acceso.
4. Configurar las variables de la tabla y desplegar la web. El panel requiere autorización individual incluso cuando está activo. Mantener la configuración base de la aplicación, incluido `DATA_MODE=demo`, para que el resumen de ejemplo siga aislado.
5. En **Integrations → Add integration → API** registrar la configuración con el identificador exacto. Los campos de credencial de la demo son solo para pruebas. Para Brevo usar una clave ficticia en ese formulario. En **Saved APIs → Set up live sync**, elegir **Authorize with Google** o introducir la clave autorizada únicamente en **Live Brevo API key**. La autorización pone la primera carga en cola. Una API personalizada no inicia consultas.
6. Si se utiliza Supabase Cron, comprobar el estado de la primera carga. Solo en instalaciones sin Supabase Cron, ejecutar `npm run sync:schedule` como servicio privado supervisado con Node 24, las dependencias de desarrollo instaladas y los secretos del proceso. Como alternativa, programar `npm run sync:live` cada 15 minutos. Elegir un solo mecanismo. La versión independiente requiere su propio proceso.

| Entorno | Configuración |
| --- | --- |
| Web | `LIVE_REPORTS_ENABLED=yes` permite consultar el panel. Para gestionar las conexiones, añadir `LIVE_MANAGEMENT_ENABLED=yes` y `LIVE_APP_ORIGIN` con el origen HTTPS exacto sin barra final. |
| Web y proceso | `LIVE_CREDENTIAL_KEY` con 32 bytes aleatorios en 64 caracteres hexadecimales, independiente de `API_INTEGRATIONS_KEY`. Para Google, añadir `LIVE_GOOGLE_CLIENT_ID` y `LIVE_GOOGLE_CLIENT_SECRET`. |
| Función de Vercel o proceso independiente | `LIVE_SYNC_ENABLED=yes`, `LIVE_SYNC_DATABASE_URL` con esquema `postgres://`, usuario de servicio y conexión directa o de sesión por el puerto 5432, y `LIVE_SYNC_DATABASE_CA` con el certificado raíz en base64. El pool de transacciones de la web es incompatible con los bloqueos de sesión. |

## Operación y pruebas

La cola se comprueba cada 15 minutos. La primera carga abarca 90 días. La actualización diaria comienza a partir de las 09:00 de Madrid. **Sync now** solicita una ejecución en el siguiente ciclo, incluso antes de las 09:00. El panel visible se actualiza cada cinco minutos y cada 30 segundos si hay solicitudes pendientes. Verificar los totales y la cobertura con el proveedor antes de distribuir informes.

**Disconnect** elimina la credencial guardada, detiene nuevas cargas y oculta los datos anteriores. El histórico permanece en PostgreSQL. Para retirar el acceso externo, revocar también la concesión o la clave en el proveedor. Antes de borrar una configuración vinculada hay que desconectarla.

`npm run test:live` inicia PostgreSQL temporal en el puerto local 55439 y usa respuestas simuladas. Comprueba los tres adaptadores, los permisos, el consentimiento de un solo uso, la carga inicial, los totales del panel, los reintentos y la desconexión. No necesita cuentas de marketing.
