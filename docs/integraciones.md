# Integraciones de solo lectura

Estado inicial desactivado. No hay cuentas vinculadas, consentimiento registrado, tareas instaladas ni datos de muestra en esta vista. La sección de demostración sigue en `/?view=integrations`. Sus botones, los CSV y sus informes conservan el funcionamiento anterior. No hay importación automática desde el entorno de demostración.

## Inspección local

Con los servicios locales iniciados, abre [Integraciones](http://127.0.0.1:3000/integraciones) con una sesión de Administración. Si el navegador te lleva al acceso, inicia sesión y vuelve a abrir el enlace. La página es independiente del menú de la demo. Se puede inspeccionar sin instalar el esquema y sin credenciales de proveedores. Los indicadores y las descargas solo se habilitan cuando hay datos autorizados para el periodo.

En el despliegue actual la ruta y las descargas se bloquean por defecto. La vista solo consulta PostgreSQL. Las solicitudes a proveedores se ejecutan desde un proceso privado independiente. Los secretos de marketing no se pasan al navegador ni se suministran a la aplicación web.

## Recorrido de los datos

1. Un administrador autorizado provisiona una cuenta por proveedor y los permisos de lectura en el esquema opcional. Se puede deshabilitar una fuente sin perder su histórico.
2. El proceso de sincronización comprueba los permisos, solicita solo agregados, limita la paginación y valida fechas, métricas, cantidades y duplicados. Las respuestas HTTP tienen un límite de 15 segundos por intento. Los errores transitorios se reintentan hasta dos veces. Si el proveedor pide una espera larga, el proceso aplaza la consulta.
3. PostgreSQL registra por fuente y día de ejecución los intentos, intervalo, resultado, fecha, días ausentes y código de error. Las métricas se identifican por proveedor, cuenta, día y métrica. Los cambios de una carga se guardan en una única sentencia atómica. Un bloqueo de sesión evita ejecutar dos veces la misma fuente a la vez.
4. Si hay un error se conserva la última carga válida. Una respuesta vacía no sustituye un histórico. Si se omiten fechas se marca la carga parcial y se mantienen las lecturas anteriores disponibles. Un día nunca observado se muestra como N/D. Un cero comunicado por el proveedor se conserva como cero.
5. La vista y los informes PDF y Excel consultan la misma función y vuelven a verificar la sesión y los permisos. Cada descarga consulta la versión disponible en ese momento. Los gráficos tienen tablas diarias. Las comparaciones utilizan semanas de lunes a domingo o meses naturales y omiten la variación si falta cobertura. Se muestra un aviso en pantalla al caer al menos un 20 % un recuento comparable. No se envían correos ni se ejecutan acciones externas.

## Adaptadores preparados

| Fuente | Métricas | Fechas y revisiones |
| --- | --- | --- |
| [GA4 Data API](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) | Sesiones diarias de una propiedad numérica. Se comprueba Europe/Madrid y se rechazan resultados con muestreo o umbrales de privacidad. | Hasta ayer. Reconsulta siete días anteriores. |
| [Search Console](https://developers.google.com/webmaster-tools/v1/searchanalytics/query) | Clics e impresiones de búsqueda web, con [comprobación de la propiedad](https://developers.google.com/webmaster-tools/v1/sites/get). CTR calculado con sumas de clics e impresiones. | Datos finales en la zona del Pacífico de EE. UU. Se dejan tres días de margen y se revisan diez días. |
| [Brevo Email Campaigns](https://developers.brevo.com/reference/get-email-campaigns) | Envíos y entregas acumulados de campañas enviadas, agrupados por día de envío UTC. Se comprueba la identidad de la cuenta. No representan la actividad ocurrida ese día. | Hasta ayer. Reconsulta catorce días. Los cambios de campañas más antiguas requieren una revisión adicional. |

Se realizan consultas paginadas. En Brevo se solicita un intervalo UTC por día para asociar los acumulados al día de envío sin usar la fecha programada de la campaña. El servicio descarta los campos no necesarios de la respuesta. No se guardan contactos, cuerpos de correo, rutas visitadas ni consultas de búsqueda.

Para ampliar el catálogo, añade un contrato de métricas y sus unidades en `src/server/connectors/live/model.ts`, un adaptador con `verify` y `extract`, la selección de credenciales en el proceso privado, reglas de agregación en `report.ts`, una migración opcional y pruebas sin red. Google Ads, YouTube, LinkedIn y Webflow aún no tienen adaptadores reales. Los webhooks y la distribución de alertas quedan fuera del proceso diario.

## Puesta en marcha posterior a la autorización

**No ejecutar sobre la demo publicada.** Antes de activar la lectura real, utilizar una instalación aprobada con identidades individuales de confianza, renovar cualquier credencial expuesta y confirmar el alojamiento. No habilitar el acceso de usuarios de prueba a datos corporativos.

1. Revisar y aplicar expresamente `supabase/migrations/optional/001_live.sql` una sola vez en la base aprobada que tenga el rol `hub` y la función `public.actor()`. El instalador normal recorre solo los SQL del primer nivel. No hace falta repetir la carga de demostración ni ejecutar `npm run online`.
2. El propietario de la base crea un usuario de servicio `intera_worker` sin permisos administrativos, con acceso al rol `intera_sync` mediante `SET ROLE`. El proceso requiere una conexión directa o de sesión con TLS verificado. No usar la conexión de transacciones del servidor web. El esquema concede lectura a `hub` con políticas por fila. Configurar los UUID permitidos en `intera_live.readers` y las cuentas en `intera_live.sources`. Se requiere además el rol Administración de la aplicación. Esta versión presupone una organización y una cuenta por proveedor.
3. En Google, configurar el [consentimiento OAuth de acceso sin conexión](https://developers.google.com/identity/protocols/oauth2/web-server) con el permiso de solo lectura de Analytics o Search Console. El módulo `consent.ts` prepara el enlace y valida la devolución con estado de un uso, sesión, caducidad y PKCE. Falta vincular esta operación con una ruta privada de administración y el almacén de secretos aprobado. También se puede provisionar la concesión previamente fuera de la aplicación. El proceso renueva el token de acceso al ejecutar la consulta. Si se revoca el permiso, se requiere una nueva autorización.
4. Entregar los secretos solo al proceso privado a través del gestor de secretos. No incluirlos en el código, los registros ni el repositorio. Activar únicamente fuentes comprobadas cambiando `enabled` en la tabla de fuentes.

| Configuración privada | Finalidad |
| --- | --- |
| `LIVE_SYNC_DATABASE_URL`, `LIVE_SYNC_DATABASE_CA` | Conexión del usuario de servicio por sesión y certificado raíz en base64. |
| `LIVE_GOOGLE_CLIENT_ID`, `LIVE_GOOGLE_CLIENT_SECRET` | Cliente de Google aprobado. |
| `LIVE_GA4_REFRESH_TOKEN`, `LIVE_SEARCH_REFRESH_TOKEN` | Autorizaciones independientes y limitadas por fuente. |
| `LIVE_BREVO_KEY` | Clave de la cuenta autorizada. El adaptador solo hace lecturas. |
| `LIVE_SYNC_ENABLED` | La tarea exige el valor explícito `yes`. |

5. En una máquina privada supervisada con Node 24, dependencias de desarrollo instaladas y las variables anteriores, usar `node_modules/.bin/tsx scripts/sync-live.ts --schedule`. Alternativamente, invocar una vez cada 15 minutos sin esa opción desde un planificador autorizado. Usar un solo mecanismo. No se instala ningún proceso automáticamente.
6. La tarea comienza a las 09:00 de Madrid o en la primera ejecución posterior del día. Carga inicialmente 90 días por fuente. Una ejecución correcta o parcial se omite el resto del día. Los fallos admiten hasta tres intentos diarios por fuente. Los huecos por interrupciones largas se recuperan en ventanas de hasta 90 días. Revisar el estado de cada fuente y contrastar las cifras con el panel original antes de habilitar los informes.
7. Solo tras esas comprobaciones, habilitar la vista en la instalación aprobada mediante `LIVE_REPORTS_ENABLED=yes` en el servidor web. Este indicador es independiente del proceso de extracción. La página abierta vuelve a consultar la base cada cinco minutos y al recuperar visibilidad. Las métricas pueden tener un retraso propio del proveedor.
8. Para detener la extracción, parar el proceso y retirar la habilitación. Desactivar la fuente en la base impide nuevas lecturas de esa fuente y oculta los agregados en la vista. Para retirar permisos, revocar las concesiones en los proveedores y retirar los secretos y los lectores autorizados.

## Pruebas sin cuentas reales

- `npm run lint`, `npm run typecheck`, `npm test` y `npm run build` verifican el proyecto. Los adaptadores usan respuestas de prueba inyectadas en memoria.
- `node_modules/.bin/tsx scripts/check-live.ts` requiere PostgreSQL local de demostración sin el esquema opcional instalado. Crea el esquema y prueba las políticas, fallos e idempotencia dentro de una transacción que revierte al terminar.
- `npm run test:e2e -- tests/live.spec.ts` verifica la vista local sin fuentes, el control de acceso, la ausencia de descargas sin datos y la navegación en móvil y escritorio. Las pruebas bloquean las peticiones del navegador a dominios externos.
