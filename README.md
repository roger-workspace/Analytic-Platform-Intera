# INTERA Marketing Intelligence Hub

Primer hito local para el equipo de Marketing. El panel compara semanas completas de lunes a domingo y meses naturales, con fechas de calendario de Madrid. La única modalidad habilitada es **Datos de demostración**. No requiere cuentas de marketing, proveedores de IA, Docker ni servicios de pago.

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

## Probar el panel

1. Abre `.local/access.txt` en un editor local. Cada línea contiene el correo de una cuenta de prueba y su contraseña generada. `admin@intera.test` puede gestionar las conexiones simuladas y generar informes. `reader@intera.test` puede consultar y descargar los informes publicados. El alta pública está cerrada. La carga inicial da de alta ambas invitaciones ya confirmadas mediante la API de administración.
2. En Resumen, pulsa el intervalo de fechas, elige Semana o Mes y pulsa Aplicar. Noviembre de 2026 es el mes predeterminado. Abre la información de cada tarjeta para consultar fuente, actualización, cobertura y valor anterior. El botón de tabla junto al selector del gráfico muestra los valores diarios.
3. En Exportar, descarga el PDF y el Excel. Los enlaces duran 15 minutos, dependen de la sesión y dejan de funcionar al regenerar el informe. Actualiza la página para renovarlos. Los archivos se generan en memoria con una copia de los datos autorizada para la organización. La descarga solo se ofrece si la copia coincide con la consulta actual.
4. En Integraciones, Administración puede desconectar una fuente de ejemplo. Las demás siguen visibles. Si los resultados cambian, genera el nuevo informe en Informes con una cuenta autorizada. Vuelve a conectar la fuente para recuperar el resumen completo.
5. Cierra sesión con el icono de salida. Para recuperar la contraseña solicita un código en Acceso y consulta `.local/recovery.txt`. El buzón guarda solo el último código recibido, sin enviar correo externo. Tras el cambio, usa la contraseña nueva. El archivo de acceso contiene únicamente las contraseñas iniciales.

Las sesiones duran una hora y requieren un nuevo acceso al expirar. Antes de leer datos o descargar archivos, el servidor valida al usuario, comprueba la [sesión activa en Supabase](https://supabase.com/docs/guides/auth/sessions), consulta la membresía y aplica RLS. El permiso de generación empieza en Dirección. Administración es el único rol con permiso para cambiar conexiones. Programaciones, plantillas, Entra ID, MFA e IA quedan pendientes.

## Datos y restauración

Los adaptadores reproducibles en `src/server/connectors/demo.ts` cubren del 1 de diciembre de 2025 al 20 de diciembre de 2026. La serie de diciembre de 2025 sirve de comparación. Las fechas se manejan como días civiles. El 4 de marzo hay cero impresiones y el CTR es N/D. El 10 de septiembre faltan datos de Search Console. Diciembre de 2026 es parcial y contiene datos provisionales desde el día 18. Las entregas de Brevo son actividad diaria simulada.

Con los servicios iniciados, `npm run seed` restaura las contraseñas iniciales de las dos cuentas de prueba, sus roles, las conexiones, las métricas y los informes. La auditoría permanece. Si cambias de versión del esquema, reinicia primero `npm run demo`. Para reconstruir desde cero, detén los procesos y mueve juntos `.local` y `.env.local` a una ubicación privada fuera del proyecto antes de repetir el arranque inicial. Se generarán nuevas credenciales.

## Comprobaciones

| Comando | Alcance |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript estricto |
| `npm test` | Vitest, calendario, CTR, bases cero, cobertura y reparto de sesiones |
| `npm run test:db` | Con PostgreSQL iniciado, simula una caída y repite la sincronización en tablas temporales. Comprueba RLS sin usuario |
| `npm run test:e2e` | Con la demo restaurada y la web activa, prueba Chrome de escritorio y móvil, permisos, accesibilidad del resumen, recuperación con una cuenta efímera y descargas con PDF.js y ExcelJS |
| `npm run build` | Compilación optimizada |
| `npm start` | Servidor de la compilación local con el puerto 3000 libre |

Las pruebas del navegador regeneran el informe de diciembre y usan el buzón local. Evita recuperar otra contraseña al mismo tiempo. Las capturas se guardan en `test-results/` sin credenciales. La validación automática de archivos no sustituye la revisión visual en Excel para Mac y Windows.

## Primer conector real previsto

GA4 corresponde al segundo hito. La demo rechaza configuraciones ajenas al entorno local. Estas instrucciones preparan una integración futura y no activan llamadas reales.

1. Tras la autorización de INTERA, identifica la propiedad numérica, su zona horaria y un proyecto de Google Cloud aprobado con Analytics Data API habilitada. Concede acceso de lectura a la propiedad a la identidad del conector según la [guía de Google](https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart).
2. Configura credenciales predeterminadas de aplicación en el servidor del entorno real y solicita el alcance `https://www.googleapis.com/auth/analytics.readonly`. Conserva el identificador de propiedad en una conexión separada. Mantén las claves y los tokens fuera del proyecto.
3. Implementa un adaptador en `src/server/connectors` que verifique la propiedad y consulte [runReport](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport) para sesiones por fecha y página de entrada. Valida las dimensiones, pagina, comprueba la zona y contrasta una semana con GA4 antes de habilitar la fuente.
4. Registra la cobertura y los errores por cuenta. Mantén los datos sintéticos aislados. Ante un fallo conserva la última sincronización válida con su fecha y marca el intervalo afectado.

La interfaz se sirve en español. Los textos principales se agrupan en `src/messages.ts`. Quedan textos secundarios en componentes y exportaciones para una futura traducción completa.

## Integraciones manuales

Entra con Administración y abre [Integraciones](http://127.0.0.1:3000/?view=integrations). Pulsa **Añadir integración**, selecciona **Archivo CSV**, lee las instrucciones y elige una plataforma y un nombre. Puedes crear la integración vacía o cargar un CSV de prueba. En cada integración puedes consultar los datos, reemplazarlos con otro CSV o eliminar el registro tras confirmarlo. El nombre no puede repetirse para la misma plataforma.

La plantilla admite UTF-8, hasta 500 registros y 64 KB. La primera fila debe contener `fecha,metrica,valor`. También admite punto y coma como separador. Usa fechas AAAA-MM-DD y recuentos enteros no negativos sin separadores de miles. El formulario indica qué métricas admite. Cada combinación de día y métrica debe ser única. Revisa las filas en la vista previa antes de guardar. La validación se repite en el servidor.

Usa únicamente datos sintéticos agregados, sin contactos ni claves. Los registros permanecen en la tabla local `manual_integrations`, restringida a Administración mediante RLS. No se envían a proveedores ni se combinan con el resumen, los informes o las conexiones simuladas. El comando `npm run seed` conserva estas cargas. Para aplicar las migraciones pendientes con la base ya iniciada ejecuta `npm run migrate`.

## Configuración de APIs de prueba

Con Administración abre **Integraciones → Añadir integración → API → Continuar**. Elige Brevo, GA4, Search Console u **Otra plataforma**. Para una API personalizada escribe un nombre y una URL HTTPS pública sin secretos ni parámetros. Puedes indicar una cabecera para la clave API, introducir un token Bearer o dejar pendiente la autorización OAuth. Usa exclusivamente credenciales ficticias y escríbelas solo en el campo de credencial.

La lista permite sustituir una credencial o eliminar la configuración. Guardar no verifica la API, inicia OAuth ni activa la sincronización. Los registros de `integration_setup.apis` se mantienen separados de los CSV, las fuentes simuladas y el [proceso privado de datos reales](docs/integraciones.md). Una API nueva requiere un adaptador que valide el destino y traduzca las respuestas a métricas antes de poder sincronizar.

Al iniciar la demo local, `npm run demo` aplica la migración 003 y crea una clave independiente de cifrado. El rol web puede escribir credenciales cifradas y consultar solo metadatos. El registro de auditoría contiene la acción y el identificador de la configuración.

Para actualizar una demo ya publicada sin reiniciarla, aplica [003_api_integrations.sql](supabase/migrations/003_api_integrations.sql) una sola vez en Supabase y registra el nombre del archivo en `public.applied_migrations(filename)` en la misma transacción. Configura en Vercel `API_INTEGRATIONS_KEY` con 32 bytes aleatorios independientes codificados como 64 caracteres hexadecimales. Conserva la clave en el gestor de secretos y vuelve a desplegar. Sin la migración, CSV sigue funcionando. Sin la clave de cifrado solo se pueden preparar registros OAuth. Evita ejecutar `npm run online` para esta actualización, pues restablece los datos de prueba.

## Demo en línea

La demo puede publicarse en Vercel con Supabase, siempre con datos sintéticos. Rellena `.env.online`, guarda el certificado del proyecto en `.local/supabase-ca.crt` y ejecuta `npm run online`. El comando crea el rol limitado `hub`, aplica las migraciones, carga los datos y genera `.local/vercel.env` con las variables para Vercel y `.local/online-access.txt` con los accesos. Ambos archivos son privados. Repetirlo restaura las conexiones, los informes y las contraseñas de prueba.

En línea, la recuperación de contraseña está desactivada porque no hay servicio de correo. `vercel.json` ejecuta el servidor en Fráncfort, por lo que conviene crear el proyecto de Supabase en esa misma región.

## Apariencia e identidad

El botón **Apariencia** está en la pantalla de acceso y en la cabecera del panel. Permite elegir Modo claro, Modo oscuro o Usar tema del sistema. El navegador recuerda la elección local y la sincroniza entre pestañas. El logotipo usa los trazados SVG de la [cabecera oficial de INTERA Group](https://www.intera-group.com/), con color adaptado al fondo.

## Rediseño visual

La rama `codex/intera-visual` parte de la versión `5e831c0` de `codex/intera-hub`. Mantiene la misma base de datos. Para iniciar la nueva interfaz con los datos anteriores basta con arrancar los servicios locales y la web. No repitas la carga inicial si quieres conservar tus ajustes.

La barra lateral se puede contraer en escritorio. En móvil se abre con **Menú**. En **Resumen** puedes consultar cuatro indicadores, la evolución diaria, las sesiones por canal y las tablas de páginas y campañas. En **Canales** puedes alternar entre barras y líneas y consultar los gráficos o tablas de adquisición, páginas y campañas. Al cambiar de vista se conserva el periodo elegido. El pie del acceso y del panel enlaza al aviso legal y a las políticas de privacidad y cookies de INTERA Group en inglés. En el gráfico de evolución, mueve el cursor sobre un día para comparar valores o usa **Ver tabla diaria** para recorrer la serie por teclado. Los huecos en la serie representan días sin datos. El fondo azul del acceso se puede pausar y reanudar. Si el sistema solicita reducir el movimiento, el fondo se muestra estático y se desactivan las animaciones de entrada.

Consulta el [origen de los recursos visuales](docs/visual-assets.md) para identificar las marcas de las integraciones y el fondo animado del acceso.
