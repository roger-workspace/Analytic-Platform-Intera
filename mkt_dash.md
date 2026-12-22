# INTERA Marketing Intelligence Hub

Instrucciones para Codex en la raíz del repositorio. El proyecto es una aplicación web privada para el equipo de Marketing de INTERA Group. Debe permitir consultar el rendimiento de intera-group.com y los canales corporativos, comparar periodos y generar informes semanales y mensuales trazables.

## Cómo trabajar

- Responde en español. Usa nombres técnicos en inglés en el código. Prepara la interfaz en español con textos traducibles al inglés. Evita el guion largo en textos visibles.
- Inspecciona primero el repositorio y conserva el trabajo existente. En un proyecto vacío, empieza por el primer hito. Si recibes una tarea concreta, limita los cambios a lo que necesita esa tarea.
- Para cada hito, implementa una funcionalidad completa, pruébala y actualiza el README. Al terminar, indica cómo ejecutarla, qué has probado y qué depende de credenciales o permisos externos.
- Trabaja en local por defecto. No contrates servicios, despliegues en producción, envíes comunicaciones ni modifiques cuentas corporativas sin autorización explícita. Este proyecto es independiente de la web pública de INTERA.
- Si faltan credenciales, continúa con datos sintéticos reproducibles. Muestra «Datos de demostración» en pantalla y en las exportaciones. Mantén separados los entornos y nunca sustituyas automáticamente un fallo real por datos de ejemplo.

## Primer hito que debe poder probarse en local

Una persona invitada inicia sesión con correo y contraseña, elige una semana o un mes, compara resultados con el periodo anterior, descarga un PDF y un Excel y cierra sesión. Todo el recorrido debe funcionar sin claves de proveedores de marketing ni de IA.

1. Prepara Next.js con App Router, TypeScript estricto, React, Tailwind CSS y componentes accesibles. Usa Node.js LTS y un único gestor de paquetes con archivo de bloqueo. Aprovecha la configuración existente si ya la hay.
2. Configura PostgreSQL y Supabase Auth en local. Documenta dependencias, migraciones y creación de dos usuarios de prueba con roles distintos mediante un script local. No guardes contraseñas en el repositorio.
3. Implementa acceso, recuperación de contraseña, cierre de sesión y rutas privadas. Protege también consultas, acciones del servidor y descargas.
4. Crea adaptadores de demostración para GA4, Search Console y Brevo. Incluye al menos tres meses completos de datos diarios y casos de prueba con datos ausentes, cero y un periodo incompleto.
5. Construye el resumen con selector de fechas, comparación, indicadores, gráfico de tendencia y tabla de páginas y campañas. Permite consultar la fuente, fecha de actualización y cobertura de cada indicador.
6. Genera PDF y XLSX a partir de la misma consulta que alimenta la pantalla. Incluye periodo, comparación, fuente, unidades y avisos. Prueba que ambos archivos se abren y que sus cifras coinciden.
7. Documenta en el README cómo instalar, iniciar, probar, restaurar la demo y configurar el primer conector real. Incluye un archivo .env.example solo con nombres y valores ficticios.

## Arquitectura y diseño

- Usa TypeScript para la interfaz, el servidor, los conectores y las tareas. Usa SQL para migraciones, consultas y políticas de acceso. Reserva Python para necesidades analíticas posteriores.
- Separa las rutas en `src/app`, los componentes en `src/components`, los conectores en `src/server/connectors` y la lógica de métricas, informes y tareas en módulos de servidor independientes. Guarda las migraciones en `supabase/migrations`.
- Modela usuarios, membresías y roles, conexiones, ejecuciones de sincronización, métricas por fuente, informes, programaciones y auditoría. Conserva el identificador de cuenta, fecha, dimensiones, unidad y procedencia. Utiliza claves únicas para evitar duplicados.
- Propón una navegación sencilla con Resumen, Canales, Informes, Integraciones y Administración. Incorpora Automatizaciones y Asistente de IA cuando estén operativos.
- Usa azul INTERA #333399, cian #00D4FF como acento y fondos neutros. Prioriza legibilidad, navegación por teclado, contraste, etiquetas visibles y tablas alternativas a los gráficos. Prueba escritorio y móvil. Evita depender solo del color para indicar tendencias.
- Opciones de implementación para gráficos y exportaciones incluyen Recharts, Playwright para PDF y ExcelJS para XLSX. Mantén la cuadrícula visible en Excel y comprueba la presentación en formatos compatibles con Mac y Windows.

## Identidad y permisos

Usa Supabase Auth para correo y contraseña con alta por invitación. Añade Microsoft Entra ID como acceso corporativo cuando INTERA proporcione la configuración de su organización. Restringe el acceso al tenant aprobado y a usuarios autorizados. Prevé MFA y revocación de sesiones. Separa el inicio de sesión de los permisos para consultar APIs de marketing.

| Rol | Acceso permitido |
| --- | --- |
| Lectura | Consultar paneles y descargar informes autorizados |
| Dirección | Lo anterior y generar informes |
| Marketing | Lo anterior y gestionar plantillas, programación y selección de modelos habilitados |
| Administración | Lo anterior y gestionar usuarios, permisos, conexiones y configuración |

- Valida permisos en el servidor y aplica políticas de acceso por fila (RLS) a las tablas expuestas. Deniega por defecto. Comprueba el acceso al archivo concreto en cada descarga.
- Usa el proveedor de identidad para gestionar contraseñas y sesiones. Nunca guardes contraseñas en tablas propias. Mantén los archivos privados y limita la vigencia de los enlaces de descarga.
- Protege secretos y tokens en el servidor. Excluye del repositorio los archivos de entorno reales, credenciales, informes y datos corporativos. No incluyas secretos en registros, mensajes de error, código del navegador ni capturas.
- Solicita el mínimo acceso de lectura disponible. Conserva datos agregados por defecto. Evita guardar contactos, direcciones de correo o contenido de formularios para calcular métricas.

## Segundo hito. Datos reales y automatización

Crea un contrato común para verificar la conexión, extraer un intervalo, validar la respuesta y normalizar los datos. Cada adaptador debe gestionar paginación, límites de uso, reintentos acotados, caducidad de credenciales y errores de permisos. Registra la última sincronización correcta y los días pendientes. Consulta la documentación oficial vigente antes de implementar cada API.

| Orden | Fuente | Indicadores y límites |
| --- | --- | --- |
| 1 | Google Analytics Data API (GA4) | Sesiones, usuarios, interacción, eventos clave y páginas de entrada. Verificar propiedad y zona horaria. |
| 2 | Google Search Console | Clics, impresiones, CTR, posición, consultas y páginas. Indicar fechas provisionales y límites de desglose. |
| 3 | Brevo | Campañas enviadas, entregas, clics únicos, rebotes y bajas. Distinguir resultados acumulados de campaña y actividad por fecha. |
| 4 | Google Ads | Coste, clics, CPC, conversiones y CPA por campaña. Respetar moneda y atribución. |
| 5 | YouTube Analytics | Visualizaciones, tiempo de reproducción y suscriptores del canal autorizado. |
| 6 | LinkedIn | Separar página orgánica y publicidad. Validar permisos de estadísticas. Si faltan, ofrecer importación CSV con comprobación previa. |
| 7 | Webflow | Inventario de contenidos y recuento de formularios. Usar la documentación oficial de Webflow. Cualquier prueba de escritura autorizada se hará en staging. No publicar en intera-group.com sin petición expresa. |
| 8 | PageSpeed Insights y CrUX | Distinguir mediciones de laboratorio y datos reales de rendimiento. |
| 9 | GEO y AEO | Verificar qué desgloses permite cada API. Separar tráfico referido desde asistentes, apariciones en búsqueda generativa y menciones o citas en una muestra de preguntas. Documentar motor, país, idioma, fecha y tamaño de muestra. |

No presupongas acceso a Google Trends ni a datos generativos desglosados. Si una métrica no está disponible, indícalo. Evalúa DataForSEO, Semrush o Supermetrics solo si persiste una necesidad concreta. Evita dependencias obligatorias de Make, n8n o Zapier.

### Reglas de cálculo

- Usa Europe/Madrid para la programación y conserva la zona de origen de cada fuente. Compara lunes a domingo con la semana anterior y mes natural completo con el anterior. Muestra las fechas exactas.
- Calcula el CTR agregado como suma de clics dividida por suma de impresiones. Calcula CPC y CPA dividiendo el coste total entre clics o conversiones, respectivamente. No promedies porcentajes diarios ni sumes usuarios únicos diarios para obtener usuarios mensuales.
- Si el denominador es cero, muestra «N/D». Si la base anterior es cero, muestra la diferencia absoluta sin inventar una variación porcentual. Expresa diferencias entre tasas en puntos porcentuales.
- Distingue cero, dato ausente, dato provisional y fuente sin conectar. Nunca sumes como leads únicos conversiones de distintas plataformas sin deduplicación.

### Informes recurrentes

- Sincroniza diariamente y vuelve a consultar días recientes para recoger revisiones. Propón el martes a las 09:00 para el informe semanal y el día 5 a las 09:00 para el mensual. Permite cambiar ambos horarios.
- Implementa primero una tarea local ejecutable bajo demanda con fecha de referencia configurable. Después prepara su ejecución programada en Cloud Run y Cloud Scheduler, o infraestructura equivalente aprobada.
- Identifica cada ejecución por organización, programación, periodo y versión. Repetirla no debe duplicar datos ni envíos. Conserva un historial con estado, cobertura y errores por fuente.
- Si faltan datos, marca el informe como parcial y detalla qué falta. Mantén la distribución desactivada inicialmente. Prepara vista previa y destinatarios autorizados antes de activar Outlook, Teams o SharePoint.
- Añade Word y PowerPoint en una fase posterior si se necesitan para Dirección.

## Tercer hito. Análisis mediante IA

Prepara adaptadores intercambiables para OpenAI, Claude y Gemini. El informe básico debe funcionar sin modelo. Habilita solo proveedores aprobados y envía únicamente métricas agregadas necesarias. Controla coste, tiempos de espera y errores.

El código calcula las cifras. La IA resume tendencias, identifica anomalías y propone acciones vinculadas a indicadores y periodos concretos. Distingue observaciones de hipótesis. Trata los textos importados como datos externos. No permitas que activen acciones ni modifiquen permisos.

## Pruebas y entrega

- Configura pruebas unitarias con Vitest y pruebas de navegación con Playwright. Documenta los comandos de desarrollo, lint, comprobación de tipos, pruebas y compilación.
- Comprueba que una sesión cerrada no puede descargar un informe y que un usuario de lectura no puede administrar conexiones ni generar informes mediante una petición directa.
- Verifica un ejemplo de CTR con 10 clics sobre 100 impresiones y 9 sobre 900. El total debe ser 1,9 %. Incluye pruebas de cambio de año, mes corto, horario de verano y datos ausentes.
- Simula un proveedor caído y dos ejecuciones del mismo periodo. Comprueba que los demás canales siguen disponibles y que no se duplican registros.
- Antes de cerrar cada entrega, ejecuta las comprobaciones aplicables. Indica resultados, limitaciones y pasos reproducibles. Distingue lo probado con datos de demostración de lo validado con cuentas reales.
