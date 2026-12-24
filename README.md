# INTERA Marketing Intelligence Hub

La aplicación se abre en inglés y muestra el panel privado de cada usuario. Una cuenta nueva comienza vacía. Los datos de ejemplo solo están disponibles en las pruebas locales.

## Conexión de Google Analytics 4

Para usar dos propiedades y actualizar las sesiones con el navegador cerrado, configura [GA4 con acceso de lectura](docs/ga4.md). El conector toma prioridad sobre un token temporal de GA4 mientras haya propiedades autorizadas. **Integrations → Google Analytics 4** inicia el acceso a ambas en un único paso. El selector mantiene separadas las cifras de cada dominio en Overview, Google Analytics, Insights y Reports.

## Activación del panel privado

Antes de publicar una actualización sobre una instalación con las migraciones 001 a 005, aplica [006_personal_dashboard.sql](supabase/migrations/006_personal_dashboard.sql) una sola vez en Supabase y registra `006_personal_dashboard.sql` en `public.applied_migrations(filename)` en la misma transacción. Crea dos tablas nuevas para las lecturas y las preferencias privadas. Conserva `API_INTEGRATIONS_KEY` en Vercel. No ejecutes `npm run online` en una instalación existente porque restablece datos y contraseñas de prueba. El servidor admite `DATA_MODE=live` y acepta el valor histórico de esta variable en instalaciones existentes.

Antes de conectar cuentas externas, usa accesos individuales autorizados y renueva las credenciales de prueba o expuestas.

Para las conexiones manuales con clave o token temporal, sigue estos pasos.

1. Abre **Integrations → My API keys → Add API key**. Guarda una clave de Brevo o un token de acceso de Google con permisos de lectura. El servidor comprueba la credencial.
2. En **Dashboard sources**, indica el identificador de propiedad de GA4 (zona Europe/Madrid) o la propiedad exacta de Search Console. Brevo identifica la cuenta automáticamente. Pulsa **Connect to dashboard**. Las demás claves del catálogo permiten consultar el resumen del servicio.
3. La primera lectura solicita hasta 90 días. Se conserva un máximo de 365 días. El panel solicita una actualización diaria a partir de las 09:00 de Madrid mientras está visible. **Refresh now** permite actualizarlo manualmente. Si el token caduca, usa **Replace key** y vuelve a vincular la propiedad. La sincronización programada de fuentes compartidas se gestiona por separado.
4. Para LinkedIn y YouTube, importa un CSV en **Social channels**. Usa la cabecera `date,metric,value`, fechas ISO, métricas admitidas y enteros no negativos. Cada archivo sustituye las lecturas de esa plataforma en tu cuenta. El límite es de 500 filas y 64 KB. Las secciones aparecen al tener lecturas.
5. **Overview** compara 30 días con los 30 anteriores por defecto. Los datos incompletos o desactualizados suspenden las comparaciones afectadas. **Insights** permite configurar objetivos y alertas para las métricas de los conectores. **Reports** permite descargar PDF y Excel a los perfiles con permiso de generación. Para las fuentes CSV, el PDF muestra la última lectura de cada métrica y Excel incluye todas las lecturas del periodo.

## Arranque

Usa Node.js 24 LTS, npm, curl y tar. Se probó en macOS con Apple Silicon. El instalador también selecciona binarios para Linux arm64 y x64. La primera instalación requiere acceso a npm y GitHub. Google Chrome es necesario para las pruebas de navegación.

En la carpeta del proyecto, abre un terminal y ejecuta lo siguiente.

```sh
npm ci
npm run demo
```

Espera a que aparezca «Migraciones aplicadas». Mantén el terminal abierto. En otro terminal, ejecuta la carga inicial y el servidor web.

```sh
npm run seed
npm run dev
```

Abre [el panel local](http://127.0.0.1:3000). En arranques posteriores basta con ejecutar `npm run demo` y `npm run dev` en terminales distintos. Para cerrar, pulsa Ctrl+C en cada uno.

- La aplicación usa el puerto 3000. Auth, PostgreSQL, el receptor SMTP y la plantilla de recuperación usan los puertos 55431 a 55434 en 127.0.0.1.
- El instalador crea `.env.local` y `.local/` con secretos aleatorios. No copies `.env.example` encima de estos archivos. No compartas la carpeta privada ni la incluyas en Git.
- El script inicia PostgreSQL 17 y [Supabase Auth 2.200.0](https://github.com/supabase/auth/releases/tag/v2.200.0) en procesos locales. Comprueba SHA-256 al instalar el binario. Ejecuta las migraciones propias de Auth y después las de `supabase/migrations` por orden de nombre, una vez por archivo. Para cambiar el esquema añade otro archivo numerado.
- El servidor web utiliza el rol SQL limitado `hub`. Las claves de aprovisionamiento solo se usan en scripts locales. No expongas esta instalación de desarrollo en red.

## Probar el panel de ejemplo en local

Para las pruebas de regresión, inicia el servidor con `INTERA_TEST_FIXTURES=1 npm run dev` en lugar de `npm run dev`. Esta opción requiere los servicios locales y se ignora en el alojamiento en línea. Las instrucciones siguientes corresponden exclusivamente a ese entorno.

1. Abre `.local/access.txt` en un editor local. Cada línea contiene el correo de una cuenta de prueba y su contraseña generada. `admin@intera.test` puede gestionar las conexiones simuladas y generar informes. `reader@intera.test` puede consultar y descargar los informes publicados. El alta pública está cerrada. La carga inicial da de alta ambas invitaciones ya confirmadas mediante la API de administración.
2. En **Overview**, abre el calendario, elige dos fechas o un acceso rápido de **7 days**, **15 days**, **1 month** o **365 days** y pulsa **Apply**. Los accesos rápidos terminan el último día disponible. También puedes elegir **Week** o **Month** para consultar periodos del calendario. Noviembre de 2026 es el mes predeterminado. Abre la información de cada tarjeta para consultar fuente, actualización, cobertura y valor anterior. El botón de tabla junto al selector del gráfico muestra los valores diarios.
3. En **Export**, descarga el PDF y el Excel. Los enlaces duran 15 minutos, dependen de la sesión y dejan de funcionar al regenerar el informe. Actualiza la página para renovarlos. Los archivos se generan en memoria con una copia de los datos autorizada para la organización. La descarga solo se ofrece si la copia coincide con la consulta actual.
4. En **Integrations**, Administración puede desconectar una fuente de ejemplo. Las demás siguen visibles. Si los resultados cambian, genera el nuevo informe en **Reports** con una cuenta autorizada. Vuelve a conectar la fuente para recuperar el resumen completo.
5. Cierra sesión con el icono de salida. Para recuperar la contraseña solicita un código en Acceso y consulta `.local/recovery.txt`. El buzón guarda solo el último código recibido, sin enviar correo externo. Tras el cambio, usa la contraseña nueva. El archivo de acceso contiene únicamente las contraseñas iniciales.

Las sesiones duran una hora y requieren un nuevo acceso al expirar. Antes de leer datos o descargar archivos, el servidor valida al usuario, comprueba la [sesión activa en Supabase](https://supabase.com/docs/guides/auth/sessions), consulta la membresía y aplica RLS. El permiso de generación empieza en Dirección. Administración es el único rol con permiso para cambiar conexiones. La programación de envíos, las plantillas, Entra ID, MFA e IA quedan pendientes.

## Datos y restauración de pruebas

Los adaptadores reproducibles en `src/server/connectors/demo.ts` cubren del 1 de diciembre de 2025 al 20 de diciembre de 2026. La serie de diciembre de 2025 sirve de comparación. Las fechas se manejan como días civiles. El 4 de marzo hay cero impresiones y el CTR es N/A. El 10 de septiembre faltan datos de Search Console. Diciembre muestra del 1 al 20 y compara los mismos días de noviembre. Los datos provisionales de Search Console desde el 18 aparecen en una nota. Si el periodo anterior empieza antes del histórico disponible, la comparación queda sin valor. Los intervalos nuevos requieren generar su propio informe en **Reports**. Las entregas de Brevo son actividad diaria simulada.

Con los servicios iniciados, `npm run seed` restaura las contraseñas iniciales de las dos cuentas de prueba, sus roles, las conexiones, las métricas y los informes. La auditoría permanece. Si cambias de versión del esquema, reinicia primero `npm run demo`. Para reconstruir desde cero, detén los procesos y mueve juntos `.local` y `.env.local` a una ubicación privada fuera del proyecto antes de repetir el arranque inicial. Se generarán nuevas credenciales.

## Comprobaciones

| Comando | Alcance |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript estricto |
| `npm test` | Vitest, calendario, CTR, bases cero, cobertura y reparto de sesiones |
| `npm run test:live` | PostgreSQL temporal, adaptadores simulados, permisos, reintentos y totales del panel |
| `npm run test:db` | Con PostgreSQL iniciado, simula una caída y repite la sincronización en tablas temporales. Comprueba RLS sin usuario |
| `npm run test:e2e` | Con las cuentas locales de prueba y el servidor iniciado con `INTERA_TEST_FIXTURES=1 npm run dev`, prueba Chrome de escritorio y móvil, permisos, accesibilidad del resumen, recuperación con una cuenta efímera y descargas con PDF.js y ExcelJS |
| `npm run test:keys` | Tras compilar, comprueba el panel privado, las claves, las descargas, la actualización diaria y el aislamiento entre dos cuentas locales con proveedores simulados |
| `npm run build` | Compilación optimizada |
| `npm start` | Servidor de la compilación local con el puerto 3000 libre |

Las pruebas del navegador regeneran el informe de diciembre y usan el buzón local. Evita recuperar otra contraseña al mismo tiempo. Las capturas se guardan en `test-results/` sin credenciales. La validación automática de archivos no sustituye la revisión visual en Excel para Mac y Windows.

## Panel compartido de datos autorizados

La aplicación está en inglés, con i18next y los textos compartidos en `src/messages.ts`. Un administrador local puede abrir **Shared sources** para ver el [panel independiente](http://127.0.0.1:3000/integraciones). La demo funciona sin cuentas externas. Se conservan las configuraciones de prueba, las importaciones y los informes existentes.

GA4, Search Console y Brevo tienen adaptadores de lectura, carga inicial de 90 días, sincronización diaria, controles de autorización, comparativas y descargas. Todo acceso real queda desactivado por defecto. Consulta la [guía de activación](docs/integraciones.md) antes de preparar otro entorno. Supabase Cron comprueba la cola cada 15 minutos. La función de Vercel solo recibe trabajo cuando hay fuentes autorizadas con cargas pendientes o se solicita una prueba técnica.

## Insights

Abre [Insights](http://127.0.0.1:3000/?view=insights) para explorar tus métricas o entra en **Shared sources → Insights** con una cuenta autorizada. El período, la fuente y el tipo de día se aplican a todas las vistas de Insights. La demo también permite elegir un canal, una página o una campaña. Las fuentes en vivo solo aportan totales diarios. Los embudos relacionan impresiones con clics y, cuando hay envíos de Brevo, envíos con entregas. Son tasas agregadas por fuente.

Los objetivos se evalúan para el período seleccionado. Las alertas se muestran dentro del panel al abrirlo, al cambiar los filtros y al actualizar los datos. La vista compartida se actualiza cada cinco minutos mientras esté visible. Se avisa de caídas de al menos un 20 % frente al período anterior y de problemas de cobertura. Las reglas personales admiten umbrales absolutos y variaciones relativas. No se envían correos.

**Reports → Report builder** permite seleccionar métricas, incluir comparaciones o desgloses diarios e imprimir o descargar el resultado en CSV. Las plantillas recuperan los filtros y la selección de métricas para las fechas actuales. Los perfiles de lectura solo consultan. Dirección puede generar informes y guardar reglas. Marketing y Administración pueden guardar también plantillas.

Antes de publicar, aplica [005_insights.sql](supabase/migrations/005_insights.sql) una sola vez tras la migración 004 y registra `005_insights.sql` en `public.applied_migrations(filename)` en la misma transacción. Las preferencias son privadas por usuario y por modo. En local basta con `npm run migrate` con la demo activa. Evita `npm run online` para esta actualización.

## Secciones por plataforma

**Platforms** mantiene el intervalo elegido. Si una fuente tiene otro periodo disponible, abre su calendario y elige una de las opciones de **Last available**.

## Integraciones manuales del entorno de ejemplo local

Entra con Administración y abre [Integraciones](http://127.0.0.1:3000/?view=integrations). Pulsa **Add integration**, selecciona **CSV file**, lee las instrucciones y elige una plataforma y un nombre. Puedes crear la integración vacía o cargar un CSV de prueba. En cada integración puedes consultar los datos, reemplazarlos con otro CSV o eliminar el registro tras confirmarlo. El nombre no puede repetirse para la misma plataforma.

La plantilla admite UTF-8, hasta 500 registros y 64 KB. La primera fila debe contener `date,metric,value`. También se admite la cabecera anterior `fecha,metrica,valor`. También admite punto y coma como separador. Usa fechas AAAA-MM-DD y recuentos enteros no negativos sin separadores de miles. El formulario indica qué métricas admite. Cada combinación de día y métrica debe ser única. Revisa las filas en la vista previa antes de guardar. La validación se repite en el servidor.

Usa únicamente datos sintéticos agregados, sin contactos ni claves. Los registros permanecen en la tabla local `manual_integrations`, restringida a Administración mediante RLS. No se envían a proveedores ni se combinan con el resumen, los informes o las conexiones simuladas. El comando `npm run seed` conserva estas cargas. Para aplicar las migraciones pendientes con la base ya iniciada ejecuta `npm run migrate`.

## Claves personales

En **Integrations → My API keys**, usa una cuenta individual y un servicio autorizado. Las comprobaciones y consultas se envían al proveedor desde el servidor. Los tokens de acceso se sustituyen cuando caducan. Las claves personales no alimentan la demo ni el proceso compartido de **Live data**.

Antes de desplegar, aplica [004_personal_keys.sql](supabase/migrations/004_personal_keys.sql) después de la 003 y registra su nombre en `public.applied_migrations(filename)` en la misma transacción. Conserva la `API_INTEGRATIONS_KEY` existente en Vercel. No ejecutes `npm run online` para aplicar esta actualización.

Para probar el flujo con dos usuarios locales y un proveedor simulado, usa `npm run test:keys` después de `npm run build` con la demo local activa. Para ampliar el catálogo, añade un adaptador de solo lectura con destino fijo en `src/server/key-services.ts` y su prueba en `tests/personal-keys.test.ts`.

## Configuración de APIs del entorno de ejemplo local

Con Administración abre **Integrations → Add integration → API → Continue**. Elige Brevo, GA4, Search Console u **Other platform**. Para una API personalizada escribe un nombre y una URL HTTPS pública sin secretos ni parámetros. Puedes indicar una cabecera para la clave API, introducir un token Bearer o dejar pendiente la autorización OAuth. Usa exclusivamente credenciales ficticias y escríbelas solo en el campo de credencial.

La lista permite sustituir una credencial o eliminar la configuración. Guardar no verifica la API, inicia OAuth ni activa la sincronización. Los registros de `integration_setup.apis` se mantienen separados de los CSV, las fuentes simuladas y el [proceso privado de datos reales](docs/integraciones.md). Una API nueva requiere un adaptador que valide el destino y traduzca las respuestas a métricas antes de poder sincronizar.

Al iniciar la demo local, `npm run demo` aplica las migraciones pendientes y crea una clave independiente de cifrado. En las configuraciones de prueba, el rol web puede escribir credenciales cifradas y consultar solo metadatos. El registro de auditoría contiene la acción y el identificador de la configuración.

## Despliegue en línea

Publica desde la rama `main` una vez aplicadas las migraciones. Los datos de las pruebas locales se mantienen separados de Supabase. La aplicación en línea utiliza el panel privado. El proceso de sincronización compartida requiere [configuración independiente](docs/integraciones.md).

En línea, la recuperación de contraseña está desactivada porque no hay servicio de correo. `vercel.json` ejecuta el servidor en Fráncfort, por lo que conviene crear el proyecto de Supabase en esa misma región.

## Apariencia e identidad

El botón **Appearance** está en la pantalla de acceso y en la cabecera del panel. Permite elegir **Light mode**, **Dark mode** o **Use system theme**. El navegador recuerda la elección local y la sincroniza entre pestañas. El logotipo usa los trazados SVG de la [cabecera oficial de INTERA Group](https://www.intera-group.com/), con color adaptado al fondo.

## Rediseño visual

La rama de trabajo es `main`. Para iniciar la nueva interfaz con los datos anteriores basta con arrancar los servicios locales y la web. No repitas la carga inicial si quieres conservar tus ajustes.

La barra lateral se puede contraer en escritorio. En móvil se abre con **Menu**. En **Overview** puedes consultar cuatro indicadores, la evolución diaria, las sesiones por canal y las tablas de páginas y campañas. En **Channels** puedes alternar entre barras y líneas y consultar los gráficos o tablas de adquisición, páginas y campañas. Al cambiar de vista se conserva el periodo elegido. El pie del acceso y del panel enlaza al aviso legal y a las políticas de privacidad y cookies de INTERA Group en inglés. En el gráfico de evolución, mueve el cursor sobre un día para comparar valores o usa **Show daily table** para recorrer la serie por teclado. Los huecos en la serie representan días sin datos. El fondo azul del acceso se puede pausar y reanudar. Si el sistema solicita reducir el movimiento, el fondo se muestra estático y se desactivan las animaciones de entrada.

Consulta el [origen de los recursos visuales](docs/visual-assets.md) para identificar las marcas de las integraciones y el fondo animado del acceso.
