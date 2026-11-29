# Prompt para Claude Code — Plataforma web SIG UAGRM (Grupo 10: Direcciones de carrera)

> Copia todo lo que está debajo de la línea y pégalo en Claude Code, abierto en la carpeta `sig-uagrm-grupo10`.

---

Eres mi compañero de desarrollo para el proyecto final de la materia **Sistemas de Información Geográfica (INF442-SA)** de la UAGRM (Santa Cruz de la Sierra, Bolivia). Vas a construir la **plataforma web completa** del proyecto. Lee este prompt entero antes de empezar.

## 1. Contexto

- **Problema del enunciado:** docentes, estudiantes y visitantes necesitan localizar ambientes y servicios de la UAGRM.
- **Solución:** un plano geográfico (hecho en ArcMap) más **una aplicación web** que muestre la información geográfica.
- Somos el **Grupo 10: Direcciones de carrera** (`grupo_id = 10`; el modelo no fija las siglas de cada grupo, así que usa `DIRCAR` como propuesta y avísame para confirmarla con el grupo Rectorado (2)). Nuestro contenido son las oficinas de dirección de carrera de las 18 facultades. Un ejemplo de código de ambiente es `M236-DIRSIS`.
- Los 22 grupos usan un **modelo de datos común**, propuesto por el grupo Rectorado (2). **Hay que respetarlo al pie de la letra** (tablas, columnas, convenciones de código y reglas), para que después se puedan juntar los datos de todos los grupos sin choques.
- La app tiene que poder mostrar **cualquier capa del modelo**, aunque nuestra base solo tenga datos de nuestro tema. Si mañana se cargan los datos de otro grupo, deben aparecer sin cambiar código.
- Puntos del enunciado que la app tiene que cubrir sí o sí:
  - **Punto 21:** "la muestra de información alfanumérica de esos puntos apuntando el celular".
  - **Punto 22:** "mostrar el camino por donde debe recorrer el visitante desde un punto de inicio hasta un punto final (mostrar extintores, centros médicos, etc.)".

## 2. Material que ya está en la carpeta (léelo primero)

```
docs/
  modelo-comun.md                     ← FUENTE DE VERDAD del modelo (tablas, reglas, vistas, funciones, seguridad, plantilla ArcMap)
  Diseno-BD-SIG-UAGRM.docx            ← el mismo documento original del grupo Rectorado (2)
  modelo-datos-SIG-UAGRM.png          ← diagrama entidad-relación en HD
  Direcciones-de-carrera-SIG-UAGRM.docx ← documento de nuestro grupo (datos y directorio por facultad)
  PROYECTO_DE_SIG_2026.pdf            ← enunciado del proyecto
datos/
  shapefiles_base_osm/                ← capas base en GCS_WGS_1984 con campos de la plantilla:
                                        sede (3), edificio (193), area (39), via (705 tramos cortados en cada cruce),
                                        ambiente_referencia (17), punto_interes (1). Incluye LEEME.txt
  unidad/unidad_carreras_grupo10.csv  ← 98 carreras (tabla unidad, tipo = carrera). Le faltan PADRE y GRUPO a propósito
  unidad/facultades.csv               ← las 18 facultades (CODIGO = sigla, TIPO = facultad)
  unidad/ubicacion_direcciones.csv    ← edificio o localidad de cada dirección, en texto (todavía SIN coordenadas)
  unidad/directores_v2.xlsx           ← directorio completo (incluye otro personal, teléfonos, estado del dato)
```

Lee completo `docs/modelo-comun.md` antes de escribir una sola línea de SQL. Si algo del modelo no está claro o falta, **pregúntame. No inventes columnas.** Las columnas que agregues por tu cuenta deben estar justificadas y marcadas como propuesta para el grupo Rectorado (2).

## 3. Tecnología (la que acordaron los grupos, no la cambies)

| Parte | Tecnología |
|---|---|
| Base de datos | **Supabase**: PostgreSQL 17, PostGIS y pgRouting, con Auth y Storage (bucket `fotos`) |
| Frontend | **React + Vite + TypeScript**, instalable como **PWA** (`vite-plugin-pwa`) |
| Mapa | **Leaflet** (react-leaflet). Datos leídos de Supabase en GeoJSON |
| Cliente | `@supabase/supabase-js` |
| Estilos | Tailwind CSS. Interfaz **en español**, mobile-first |
| ETL / carga | Script en **Python**: `geopandas`, `pyogrio`, `psycopg`, `python-dotenv`. Lee shapefiles y CSV y carga con códigos convertidos a ids |
| Publicación | **Cloudflare Pages**, porque el GPS y la brújula del celular exigen HTTPS |
| Código | Git y GitHub |

## 4. Estructura del repositorio que quiero

```
sig-uagrm-grupo10/
  CLAUDE.md                 ← créalo: resumen del proyecto, comandos y reglas, para tus próximas sesiones
  README.md                 ← qué es, integrantes (dejar espacios para completar), cómo correr, cómo desplegar
  .env.example              ← solo nombres de variables, nunca valores reales
  .gitignore                ← incluye .env, .env.*, node_modules, dist, __pycache__, *.local
  docs/  datos/             ← ya existen, no los muevas
  supabase/
    migrations/
      0001_extensiones.sql   ← postgis (schema extensions), pgrouting, unaccent
      0002_modelo.sql        ← todas las tablas del modelo común, checks, FKs e índices GIST
      0003_reglas.sql        ← triggers: sede automática, piso válido, tolerancia GPS de 10 m, area_m2 y longitud_m con geography, actualizado_en, armar_red()
      0004_vistas.sql        ← v_leyenda, v_ambiente, v_punto_interes y vistas de control
      0005_funciones.sql     ← buscar(texto), ruta(o_lon,o_lat,d_lon,d_lat,solo_accesible,radio_m), y para el punto 21 cercanos_en_direccion(...)
      0006_seguridad.sql     ← RLS: lectura pública y escritura solo authenticated; políticas del bucket fotos
    seed/
      0100_catalogos.sql     ← grupo (los 22 temas), tipo_ambiente, tipo_punto, tipo_area, tipo_via con color e ícono
  etl/
    requirements.txt
    cargar.py                ← CLI: python etl/cargar.py --capa edificio --archivo datos/... [--grupo 10]
    validar.py               ← reporte de códigos duplicados, geometrías inválidas, vías desconectadas, puntos fuera de edificio
  web/
    (proyecto Vite)
```

## 5. Base de datos (Fase 1)

- Implementa **exactamente** las tablas de `modelo-comun.md`:
  - grupo, sede, edificio, unidad
  - tipo_ambiente y ambiente
  - tipo_punto y punto_interes
  - tipo_area y area
  - tipo_via, via y via_nodo
  - foto
- Respeta las convenciones del modelo:
  - Nombres en español, snake_case, tablas en singular.
  - `id` como clave más un `codigo` único que solo admite mayúsculas, números y guiones (con check por regex).
  - WGS84 (EPSG:4326) en la columna `geom`. Polígonos como MultiPolygon y vías como LineString.
  - `creado_en`, `actualizado_en`, `verificado_en` y `grupo_id` en las tablas de datos.
- Implementa todas las **reglas automáticas** de la sección "Reglas automáticas de la base" con sus mensajes de error en español. Por ejemplo, un ambiente a más de 10 m de su edificio se rechaza y el mensaje dice la distancia.
- `ruta()`:
  - Usa Dijkstra de pgRouting sobre `via` y `via_nodo`.
  - Conecta el origen y el destino al nodo más cercano de la red.
  - Si `solo_accesible = true`, excluye los tramos con `accesible = false` (gradas).
  - Devuelve la geometría de la ruta, la longitud en metros, el tiempo estimado a pie (1,2 m/s) y los `punto_interes` de tipo extintor, botiquín, centro médico o salida de emergencia que estén a menos de `radio_m` de la ruta.
- `buscar(texto)`:
  - Busca sin importar tildes (`unaccent`) en nombre, alias, sigla y servicios de ambiente y unidad.
  - Devuelve texto, tipo, edificio, sede y coordenada.
  - Ordena por relevancia.
- `cercanos_en_direccion(lon, lat, rumbo_grados, apertura_grados default 30, radio_m default 80)` es para el punto 21. Devuelve los ambientes y puntos de interés que caen dentro del cono de visión del celular, ordenados por distancia, con su rumbo relativo. Usa `ST_Azimuth` sobre geography o el equivalente.
- Escribe un archivo `supabase/README.md` con los pasos para ejecutar todo en el SQL Editor de Supabase, en orden. Incluye la instrucción de **desactivar el registro público** en Auth.

## 6. ETL (Fase 2)

`etl/cargar.py` lee los shapefiles y CSV de `datos/` y los carga en la base usando `DATABASE_URL` desde `.env`.

- Convierte los **códigos de texto en ids**: TIPO → tipo_*, SEDE → sede, EDIFICIO → edificio y UNIDAD → unidad.
- Convierte S/N en booleanos.
- Las listas ALIAS y SERVICIOS pueden venir separadas por `;` o en formato de arreglo de Postgres (`{"a","b"}`, como en nuestro CSV). Acepta los dos.
- Para la unidad:
  - Carga primero `facultades.csv`, con `tipo = facultad` y `grupo_id = 9`, porque son del grupo 9.
  - Después carga `unidad_carreras_grupo10.csv` con `grupo_id = 10`.
  - **PADRE se deduce del prefijo del código** (`FICCT-SIS` → `FICCT`).
- Para `shapefiles_base_osm`:
  - Ignora `OSM_ID`, `OSM_TIPO`, `AREA_M2` y `LONG_M`, porque la base recalcula área y longitud.
  - Deja `grupo_id = 10` y `verificado_en` en null.
  - `ambiente_referencia.shp` **no se carga** en `ambiente`, porque no tiene CODIGO. Solo sirve como capa de referencia.
- Hace upsert por `codigo`, para que se pueda volver a ejecutar sin duplicar.
- Al final imprime un resumen: insertados, actualizados y rechazados con motivo.
- **Las oficinas de dirección de carrera (`ambiente`) todavía no tienen coordenadas**, se van a levantar en campo con SW Maps. Deja listo el flujo para cargar un `ambiente.shp` con los campos de la plantilla cuando lo tengamos. **No inventes coordenadas.** Para probar, crea un `datos/prueba/ambiente_prueba.geojson` con 3 puntos de ejemplo, marcado claramente como datos de prueba y fuera del flujo real.

## 7. Aplicación web (Fases 3 a 5)

### Pantalla principal: mapa
- Centrado en la Ciudad Universitaria, con selector de sede: CU, Campus y Vallecito.
- Mapa base OSM con la atribución **"© colaboradores de OpenStreetMap"** siempre visible, porque la licencia ODbL lo exige.
- Capas activables:
  - Sedes y edificios: polígonos con su código y nombre.
  - Áreas: canchas, parqueos, plazas y áreas verdes.
  - Vías: senderos, vías internas y pasillos techados.
  - Ambientes por categoría.
  - Puntos de interés: entradas, extintores, sanitarios, etc.
- **Leyenda generada desde `v_leyenda`**, con color e ícono desde la base. Nada de colores fijos en el código.
- Clic en cualquier elemento → **ficha** con los datos alfanuméricos:
  - nombre, unidad, responsable y cargo, edificio, piso, referencia, horario, teléfono, servicios y correo;
  - fotos de Storage, con la principal primero;
  - estado "verificado en campo / sin verificar";
  - botón "Cómo llegar".

### Buscador "¿Dónde queda…?"
- Usa `buscar()` con debounce.
- Al elegir un resultado, centra el mapa y abre la ficha.

### Directorio de direcciones de carrera (nuestro tema)
- Página con las 18 facultades y sus carreras: director(a), cargo, correo, ubicación y "ver en el mapa".
- Filtro por facultad y búsqueda por nombre de carrera o director.
- Las carreras de facultades integrales de provincia se muestran con su localidad. Si no tienen geometría en la base, no se muestra el botón de mapa.

### Punto 21: "Apuntar con el celular"
- Modo que pide permiso de **GPS** (`watchPosition`, alta precisión) y de **brújula** (`DeviceOrientationEvent`).
  - En iOS hay que pedir `requestPermission()` con un botón; en Android se usa `webkitCompassHeading` o `alpha` absoluto.
- Muestra:
  - un cono de visión en el mapa;
  - la lista de lo que hay en esa dirección según `cercanos_en_direccion()`, con distancia y flecha;
  - la ficha del elemento más cercano al centro del cono.
- Si el dispositivo no tiene brújula, cae a "lo más cercano a mí" en un radio.
- Muestra la precisión del GPS en metros y avisa si es mala (más de 25 m).

### Punto 22: Rutas
- Origen: "mi ubicación", un clic en el mapa o un resultado del buscador. Destino: igual.
- Interruptor "Solo accesible (sin gradas)".
- Llama a `ruta()` y dibuja la línea.
- Muestra distancia, tiempo a pie, y los extintores, botiquines y centros médicos cercanos a la ruta con su ícono.
- Mensaje claro si no hay red que conecte origen y destino.

### Administración (solo con sesión)
- Login con email y contraseña de Supabase Auth. Sin registro público.
- Editar los atributos de unidad y ambiente de nuestro grupo, y marcar "verificado hoy".
- Mover un punto en el mapa, respetando la regla de los 10 m y mostrando el error de la base si se rechaza.
- Subir fotos al bucket `fotos` con la ruta `<GRUPO>/<CODIGO del elemento>/<archivo>`, más tipo y principal.
- Panel de control de calidad con las vistas `v_ambiente_fuera_de_edificio`, `v_via_desconectada` y `v_entrada_sin_via`.

### PWA y calidad
- Instalable, con ícono y nombre "Mapa UAGRM — Direcciones de carrera".
- Las capas base quedan en caché para usarlas con mala señal.
- Accesible: contraste, tamaños táctiles de 44 px y etiquetas.
- Funciona bien en un celular Android de gama media.
- Todo el texto de la interfaz va en español de Bolivia.

## 8. Seguridad (obligatorio)

- En el frontend solo van la `VITE_SUPABASE_URL` y la `VITE_SUPABASE_ANON_KEY`, que es pública por diseño.
- La contraseña de la base y la `service_role` **nunca** van al frontend ni a GitHub. Solo se usan en `.env` local para el ETL.
- Antes del primer commit, verifica que `.gitignore` excluya `.env`. Si detectas una clave en un archivo versionado, detente y avísame.
- RLS activado en todas las tablas: lectura pública y escritura solo para usuarios `authenticated`.

## 9. Forma de trabajar

1. **Trabaja por fases y detente al final de cada una** para que yo revise y confirme antes de seguir:
   - Fase 0: estructura, CLAUDE.md, README y .gitignore.
   - Fase 1: SQL.
   - Fase 2: ETL.
   - Fase 3: mapa, capas, leyenda, ficha y buscador.
   - Fase 4: directorio y rutas (punto 22).
   - Fase 5: apuntar con el celular (punto 21), administración y PWA.
   - Fase 6: despliegue en Cloudflare Pages y pruebas finales.
2. Al empezar cada fase, dime en 3 a 5 líneas qué vas a hacer. Al terminarla, dime:
   - qué archivos creaste;
   - cómo lo pruebo yo (comandos exactos);
   - qué tengo que hacer a mano en Supabase o en Cloudflare, paso a paso. Un paso a la vez si es en una interfaz web.
3. Cada fase tiene que **funcionar y compilar**: `npm run build`, `npm run lint` y `tsc --noEmit` sin errores. Para el SQL, incluye un `supabase/pruebas.sql` con consultas que demuestren cada regla y función. Por ejemplo, insertar un punto a 15 m de su edificio y ver el rechazo.
4. Haz commits pequeños con mensajes en español (`feat: capa de edificios con leyenda`). No hagas push sin que yo lo pida.
5. Si una instrucción mía choca con `docs/modelo-comun.md`, gana el modelo común. Avísame del conflicto.
6. No borres ni modifiques nada dentro de `docs/` ni `datos/`. Si necesitas transformar datos, genera archivos nuevos en otra carpeta.

Empieza por la **Fase 0**: lee `docs/modelo-comun.md`, `docs/Direcciones-de-carrera-SIG-UAGRM.docx` y `datos/shapefiles_base_osm/LEEME.txt`, revisa los campos reales de los shapefiles y CSV, y propónme la estructura antes de crear la Fase 1.
