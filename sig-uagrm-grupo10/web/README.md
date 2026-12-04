# Mapa UAGRM — Publicado

Visor React + Vite + TypeScript + react-leaflet y Tailwind. Incluye mapa, fichas, búsqueda, directorio, rutas, modo de apuntar, administración con sesión y PWA. ArcMap sigue siendo la herramienta de edición cartográfica; Leaflet dibuja la información en el navegador, según el prompt adoptado.

La revisión **0.10.0** conserva las ubicaciones y mejora filtros por sede, selección de ubicaciones, consulta sin conexión y recuperación ante fallos de guardado. Los GPS de Psicología y Turismo continúan en Ciudad Universitaria por confirmación del usuario. Las fuentes que mencionan otros módulos se conservan como discrepancias documentales, sin añadir puntos de oficinas a producción.

La versión **0.9.2** ubica las **98 carreras**: 34 oficinas GPS verificadas en campo y 64 puntos con verificación cartográfica dentro del edificio y de la sede, distribuidos en diez sedes. La ficha aclara que el método cartográfico no confirma el despacho exacto. Todas usan el mismo marcador azul y el control «Oficinas de carrera y ambientes»; categorías, filtros, leyenda y contador incluyen ambos tipos de ubicación. El mapa, el buscador, el directorio y las consultas entre capas incluyen las referencias y permiten filtrar el método de verificación. Ver [cobertura completa y fuentes](../plan/cobertura-completa-oficinas.md). La captura offline permanece en **Opciones** y **Administrar**; ver [guía de campo](../plan/captura-movil-offline.md).

## Abrir en esta computadora

Requiere Node.js 24 y npm. Desde la raíz del proyecto:

```powershell
cd web
npm ci
npm run dev
```

Abrir la dirección que imprime Vite, normalmente `http://127.0.0.1:5173`. No hace falta configurar Supabase para revisar la copia local. Para detener el servidor, Ctrl+C.

## Qué probar

La versión 0.6.0 incorpora **Consulta de capas** en el panel del mapa. Permite filtrar atributos de cualquier capa, combinar hasta seis condiciones con Y/O y cruzar con otra capa por distancia, intersección o edificio compartido. Las coincidencias se resaltan en azul, tienen lista de fichas, encuadre y descarga GeoJSON. No requiere iniciar sesión. Guía y ejemplos: [consultas entre capas](../plan/consultas-entre-capas.md).

1. El mapa inicia en Ciudad Universitaria. El selector incluye diez sedes, también Hábitat y las facultades provinciales. En celular, abrir primero «Explorar mapa».
2. Activar/desactivar capas; la leyenda cambia con ellas y con la sede.
3. Buscar `CU-E001`, elegir el resultado y revisar su ficha. También se puede pulsar una geometría del mapa; con teclado, enfocar un elemento y presionar Enter.
4. Buscar `FAICHI-ZOO`: abre la ubicación aproximada dentro del Módulo 3 en San Ignacio de Velasco y cambia automáticamente a la sede Chiquitana.
5. Probar «Centrar sede», cerrar fichas con su botón o Escape y revisar en una pantalla pequeña.
6. Abrir «Directorio», filtrar por FICCT y buscar `sistemas`. Probar después FAICHI para consultar San Ignacio de Velasco y sus responsables. Las 98 carreras tienen un botón para ver su ubicación; las referencias no equivalen a GPS verificado.
7. Abrir «Rutas». Elegir origen y destino con un clic en el mapa, el buscador o «Mi ubicación». También se puede abrir «Cómo llegar» desde la ficha de un edificio para completar el destino.
8. Calcular un recorrido normal. La línea sólida sigue la red; las conexiones aproximadas hasta sus nodos se dibujan discontinuas. «Solo accesible» explica por qué la fuente actual no permite confirmar una ruta accesible.

La ficha muestra los campos disponibles, servicios, enlaces y estado de verificación. Los pisos y la accesibilidad desconocidos se presentan como «Sin datos». Las fotos reales se leen de Storage cuando existen, con la principal primero. Las posiciones aproximadas conservan su método y procedencia en los datos. «Cómo llegar» usa lugares con geometría registrada y no se ofrece como ruta exacta para una referencia interior estimada.

## Directorio y referencias

El directorio toma las 18 facultades y 98 carreras de unidad, por padre_id. Filtra por facultad y por carrera, código o responsable, sin distinguir tildes. Conserva los tres responsables ausentes como datos sin registrar.

`public/datos/ubicaciones.json` conserva las 98 referencias de ubicacion_direcciones.csv, incluidas las 15 marcas de pendiente. Son texto documental, también en modo Supabase: no se agregan columnas al modelo ni se resuelve un módulo por semejanza. Para actualizar esta copia desde la raíz: `python scripts/exportar_directorio.py`. El exportador general también la actualiza.

El botón de mapa requiere un ambiente Point vinculado a la carrera y una sede disponible. Si dos ambientes pertenecen a la misma carrera se ofrecen ambos. Las localidades de provincia y los módulos sin ambiente no producen un botón de mapa. Si falla el archivo de referencias, las carreras siguen visibles con un aviso y una opción de reintento.

## Rutas y GPS

En modo Supabase, se llama a `ruta(o_lon,o_lat,d_lon,d_lat,solo_accesible,radio_m)`. En la copia local, se calcula Dijkstra sobre los nodos y geometrías de las 690 vías aceptadas, con longitudes WGS84 de GeographicLib. El modo local se identifica en la interfaz. No se usan servicios de rutas de terceros ni líneas directas como sustituto de una red desconectada.

Ambos modos escogen primero el nodo más cercano de la red completa, a un máximo de 100 m de cada extremo. En modo accesible solo se usan vías con accesible=true; no se elige otro nodo más lejano para aparentar que existe un acceso confirmado. Las curvas se conservan en ambos sentidos. El tiempo se estima a 1,2 m/s y no incluye esperas.

La fuente actual tiene **684 vías con accesibilidad desconocida, 6 marcadas no accesibles y ninguna confirmada accesible**. Por ello el modo accesible produce un mensaje claro; nunca convierte NULL en sí. Los 15 tramos rechazados siguen fuera de la red y pueden provocar discontinuidades. Las conexiones a nodos no certifican entradas a edificios.

El radio de servicios admite 0 a 1000 m, por defecto 15 m. Se incluyen extintores, botiquines, salidas de emergencia y ambientes de tipo consultorio/enfermería. La capa real solo tiene una entrada; actualmente no hay inventario de emergencia para mostrar cerca de las rutas. La ausencia de resultados no afirma que esos servicios no existan.

«Mi ubicación» pide GPS solamente al pulsar el botón, en HTTPS o localhost. Usa una lectura nueva con alta precisión; muestra la precisión y advierte si supera 25 m. Si se deniega el permiso o falla el GPS, se puede elegir un punto o buscar un lugar. No se conserva la posición anterior como si fuera una nueva lectura exitosa. El modo «Apuntar» solicita por separado GPS continuo y orientación; se detiene al salir u ocultar la página.

Editar un extremo, cambiar accesibilidad o radio, o limpiar el recorrido cancela resultados pendientes y retira la línea anterior. Cambiar la sede en el selector limpia el recorrido. Una carrera sin coordenadas no puede convertirse en un destino. El origen y el destino se pueden intercambiar.

## Apuntar, administrar e instalar

La [guía de Fase 5](../plan/fase-5.md) explica los sensores, permisos y administración. En el menú, abrir **Apuntar** y pulsar **Activar GPS y brújula**. El cono tiene 30° y 80 m; sin rumbo absoluto se muestran lugares cercanos. La copia actual tiene una entrada y cero oficinas levantadas: no se fabrican resultados. Se indica la precisión y se liberan los sensores al salir o esconder la página.

**Administrar** y **Capturar GPS** permiten entrar con la cuenta del equipo cuando Supabase está configurado. Habilitar el teléfono permite continuar localmente sin conexión y guardar GPS pendientes; la primera entrada requiere internet. No hay registro público ni contraseñas creadas por el frontend. Se editan unidades y ambientes del Grupo 10, se suben fotos y se consultan vistas de calidad con conexión. La unidad no tiene geometría ni fecha de verificación.

Los cambios compartidos requieren conexión, sesión y RLS; se comprueba `actualizado_en` para evitar sobrescribir otra edición. El GPS de un teléfono habilitado se puede guardar localmente y sincronizar después. Un movimiento rechazado conserva la geometría anterior. Las fotos admiten JPEG/PNG/WebP hasta 10 MB, con ruta leída del grupo y UUID. Si ya hay una principal, subir las adicionales sin esa opción. La limpieza de un archivo cuya ficha falla es compensatoria y reporta cualquier fallo. Un envío confirmado renueva mapa y directorio; después de subir fotos, **Recargar datos** actualiza sus fichas.

Para instalar usa **Opciones → Instalar app** en el [enlace principal](https://sig-uagrm-grupo10.pages.dev/). La instalación, versión y actualización se consultan en ese menú, sin ocupar permanentemente el mapa. Cuando el navegador ofrece instalación se abre su confirmación; en los demás casos se muestran instrucciones. El acceso permanece después de cancelar o si la oferta automática falla. Para probar sin conexión localmente, ejecutar `npm run build` y `npm run preview`, abrir `http://127.0.0.1:4173` y esperar el service worker. El servidor de desarrollo no lo habilita. La PWA precarga módulos, capas públicas y directorio; las fotos remotas y mosaicos OSM requieren red.

Al fallar Supabase se ofrece **Abrir copia pública de lectura**; si el dispositivo está sin conexión al arrancar se abre su copia con fecha y origen visibles. La lectura remota correcta conserva el snapshot público por proyecto; si no existe queda la copia ETL de lectura. Las RPC fallidas no se reemplazan silenciosamente. La cola GPS usa IndexedDB separado de la caché pública. La sesión solo persiste al habilitar el equipo y nunca se guarda la contraseña. El navegador puede eliminar datos por falta de espacio: evita incógnito, conserva respaldos y no borres datos con pendientes.

Pruebas adicionales, una después de otra desde `web/`:

```powershell
npm run test:admin
npm run build
npm run test:pwa
```

El recorrido de administración utiliza respuestas HTTP controladas sin cuenta externa; el de PWA comprueba el build real con la conexión cortada. Desde la raíz, `python scripts/probar_fase5.py` genera seis casos contrastados con PostGIS y once comprobaciones de edición/RLS/Storage en una base aislada. Los fixtures nunca entran a `public/`. Las tres suites Playwright usan carpetas de artefactos distintas; ejecutarlas en serie evita el bloqueo de procesos Vite.

MapDir y la cuenta real del equipo ya fueron verificados; ver `../plan/verificacion-admin-real.json`. La revisión de GPS y magnetómetro en un teléfono físico sigue pendiente. La web está publicada en el proyecto Cloudflare Pages existente.

## Fuente de datos

Con ambas variables públicas vacías, se utiliza `public/datos/campus.json`, rotulado en la interfaz como vista local. Esta copia se generó cargando los archivos originales mediante el ETL en PostgreSQL/PostGIS aislado. Contiene 926 geometrías aceptadas, 116 unidades (98 carreras y 18 facultades), 40 elementos de v_leyenda y las correspondencias de catálogos. No contiene los 17 puntos de referencia ni los tres ejemplos de prueba. Las 15 vías rechazadas se mantienen fuera del visor.

Para regenerar la copia, desde la raíz:

```powershell
python scripts/exportar_web.py
```

Requiere las dependencias Python y el PostgreSQL portátil preparados en Fase 2. Verifica las huellas de los originales antes y después, crea y elimina su propia base, aplica las migraciones y el ETL, y genera únicamente la copia de lectura. No consulta DATABASE_URL ni una cuenta externa.

Los colores e íconos temáticos se obtienen de v_leyenda. Las cuatro tablas tipo_* se usan solo para relacionar sus IDs con códigos. Sedes y edificios no tienen catálogo de estilo en el modelo: se muestran con una trama estructural neutra de la interfaz, diferenciada de la simbología temática. Un ícono no reconocido usa una marca genérica; nuevos tipos y grupos aparecen sin añadir filtros por grupo o editar una lista de carreras en el código.

El encuadre y las restricciones de navegación se calculan a partir del polígono de la sede seleccionada. Se permite un margen de contexto alrededor de cada sede, sin navegar libremente por toda Bolivia. Los límites de datos no se sustituyen por un rectángulo supuesto. La atribución de OpenStreetMap permanece visible; sus imágenes requieren conexión y no se precargan para uso sin red. Si tardan o fallan, se informa y las capas vectoriales siguen disponibles.

## Conectar una base Supabase

**Consulta pública 0.5.0:** el mapa incluye búsqueda de oficinas, facultad y verificación, además de las capas. El directorio combina texto, facultad, sede, estado GPS y contacto. Los datos se actualizan cada 30 segundos con conexión y al volver a la página, conservando filtros y encuadre. Un fallo mantiene la última lectura y lo avisa. La administración pausa ese refresco para proteger borradores. Ver [funcionamiento y revisión](../plan/filtros-y-actualizacion-publica.md).

Para registrar las ubicaciones reales y consultar con los nuevos filtros, ver [registro GPS y filtros públicos](../plan/registro-gps-y-filtros.md). En la versión 0.4.0, **Administrar → Ubicaciones GPS → Facultad → Carrera** abre el formulario de creación o edición. Pulsa **Guardar ubicación** para actualizar también el mapa y el directorio. Se crea un ambiente de tipo OFICINA vinculado a una carrera; no se guarda geometría en unidad. No es necesario cargar un shapefile para registrar cada oficina desde la web. Ver [recorrido y correcciones de interfaz](../plan/correccion-interfaz-gps.md).

MapDir ya está instalado y publicado. Para comprobar la cuenta creada por el usuario, completar `SIG_ADMIN_EMAIL` y `SIG_ADMIN_PASSWORD` en `.env` local y ejecutar `npm run test:admin:real`. Ver [alcance, limpieza y evidencia de la comprobación](../plan/mapdir.md). No repetir las migraciones de una base ya instalada.

No hay ningún paso manual necesario para la revisión local. Para usar una cuenta propia posteriormente:

1. Preparar su esquema y seguridad según `../supabase/README.md`, incluido el cierre del registro público. Aplicar migraciones y seed antes de cargar.
2. Cargar los archivos siguiendo `../etl/README.md`, revisar la simulación y los rechazos.
3. En `.env` de la raíz, completar únicamente las variables públicas VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para el visor. La segunda admite la clave anon o publishable pública. DATABASE_URL se reserva al ETL; jamás usar service_role o una clave secreta como variable VITE_.
4. Reiniciar Vite; la interfaz indicará «Conectado a Supabase». Si una variable pública falta o una petición falla, se muestra un error: no se cambia silenciosamente a la copia local.

La compilación y el arranque se bloquean si se detecta una clave secreta/service_role en VITE_SUPABASE_ANON_KEY. El repositorio solo contiene nombres de variables y datos públicos; no se crearon credenciales.

Se leen las seis capas, unidad, v_leyenda y las tablas tipo_* con el cliente oficial. Las geometrías base se seleccionan como `geojson:geom::json`; v_ambiente y v_punto_interes ya exponen GeoJSON. Las peticiones se paginan, incluso si el servidor limita las respuestas a menos de 1000 filas. La búsqueda remota llama a `buscar` con `{texto}`, espera 300 ms tras escribir y cancela respuestas anteriores. En la copia local se realiza una búsqueda de lectura sin tildes; no se presenta como una llamada a la RPC.

Estas consultas web no agregan tablas, columnas ni migraciones SQL. MapDir ya tiene instalado el esquema y permite lectura pública; no repetir migraciones ni seed. Los casos positivos con oficinas ficticias usan respuestas controladas y las consultas geográficas también se contrastan en pruebas aisladas. Los errores de ruta no provocan una sustitución por un cálculo local cuando el modo configurado es remoto.

## Comprobaciones

Desde web/:

```powershell
npm run build
npm run lint
npm run typecheck
npm run test
npm run test:e2e
```

88 pruebas de datos cubren copia validada, directorio, búsqueda, consultas de capas, paginación, RPC, rutas y envío seguro de capturas. Catorce casos de rutas se contrastan con resultados de public.ruta() en PostgreSQL/PostGIS/pgRouting real, incluidos centros médicos y elementos de seguridad sintéticos dentro de transacciones revertidas. Nunca se exportan esos puntos de prueba a public/.

Para regenerar los resultados SQL de referencia, desde la raíz: `python scripts/probar_rutas_web.py`. Requiere el entorno PostgreSQL aislado de Fase 2 y no lee DATABASE_URL. Después ejecutar `npm run test` en web/. La comparación admite 0,2 m por la precisión de exportación y redondeo; también comprueba extremos, vértices curvos, servicios y mensajes de error.

19 recorridos del visor, 11 de administración y 6 de captura móvil verifican los flujos locales, más dos casos HTTPS de Pages. Las suites de navegador se ejecutan en serie. Las capturas quedan en `../salidas/web/` y los reportes en `test-results/`. Si Chromium no está instalado, ejecutar una vez `npx playwright install chromium`. El GPS se controla en las pruebas del navegador; no se verificó un receptor físico. `npm run test:campo:real` comprueba Auth, apertura offline y cierre sobre el sitio real, con cero escrituras de oficinas y sin imprimir credenciales.

La revisión de componentes aplica las guías de React: consultas independientes en paralelo, cancelación de efectos y solicitudes, claves estables, derivación de datos y carga diferida del mapa, directorio y planificador. GPS y brújula se solicitan solo por acción explícita. Los sensores se liberan al salir. Auth conserva la sesión en memoria por defecto; habilitar el teléfono permite conservarla para la captura local, sin guardar contraseñas. La sincronización vuelve a comprobar la cuenta y los permisos.

Fase 5: brújula, administración y PWA. Ver [la entrega y configuración detallada](../plan/fase-5.md). Publicado en https://sig-uagrm-grupo10.pages.dev/. La verificación pública está en Fase 6.

Referencias: [React Leaflet](https://react-leaflet.js.org/docs/api-map/), [Tailwind con Vite](https://tailwindcss.com/docs/installation/using-vite), [PostGIS en Supabase](https://supabase.com/docs/guides/database/extensions/postgis).

Rutas: [GeographicLib para JavaScript](https://geographiclib.sourceforge.io/html/js/), [RPC de Supabase](https://supabase.com/docs/reference/javascript/rpc), [cancelación de peticiones](https://supabase.com/docs/reference/javascript/using-modifiers-abortsignal).

## Cloudflare Pages

La [guía de Fase 6](../plan/fase-6.md) detalla la carga directa, acceso a la cuenta y verificación pública. `npm run release` compila y genera `../salidas/publicacion/sig-uagrm-grupo10.zip`. `npm run test:pages` comprueba el build con Wrangler local en el puerto 8788; respeta el servidor de desarrollo del usuario.

Sitio publicado: **[Mapa UAGRM](https://sig-uagrm-grupo10.pages.dev/)**. La cuenta ya está autorizada; para actualizar, ejecutar `npm run deploy`. No hace falta repetir la creación del proyecto. Si vence la sesión, usar `npx wrangler login --scopes account:read user:read pages:write`. La sesión queda fuera de Git.

Las dos pruebas de Pages pasaron también sobre la URL pública HTTPS. MapDir ya está conectado y la cuenta real verificada; ver `../plan/verificacion-admin-real.json`. La comprobación con GPS/magnetómetro de un teléfono real sigue pendiente.
