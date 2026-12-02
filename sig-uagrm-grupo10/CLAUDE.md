# SIG UAGRM — Grupo 10

Vigente 1/12/2026: captura móvil offline 0.7.0 autorizada expresamente. Ver `plan/captura-movil-offline.md` y `AGENTS.md`. Sustituye las restricciones históricas de administración solo en línea y sesión exclusivamente en memoria. El repositorio compartido y sus sincronizaciones se gestionan desde la raíz superior. MapDir ya está instalado: no repetir SQL ni seed.

## Fuente de verdad y estado

Actualización MapDir (2026-11-28): esquema y carga aplicados a Supabase real, registro público cerrado y cero usuarios antes de habilitar permisos de edición. Leer `plan/mapdir.md` y `plan/verificacion-mapdir.json`. No repetir migraciones; `.env` contiene credenciales locales y nunca debe imprimirse. Los estados de Supabase pendiente descritos más abajo corresponden a entregas anteriores. Cuenta del equipo creada y Auth/Storage con sesión real verificados: plan/verificacion-admin-real.json. Quedan pendientes oficinas con coordenadas reales y prueba en teléfono físico.

Leer `PROMPT_CLAUDE_CODE.md`, `docs/modelo-comun.md` y `plan/fase-0.md`.
Fases 0 a 5 completas. La Fase 1 pasó 58 pruebas SQL locales; Fase 2 carga 1.042 registros y reporta 15 vías rechazadas por sede. La Fase 3 implementa el visor; Fase 4 incorpora directorio y rutas con GPS explícito.
Leer `plan/fase-1.md`, `plan/fase-2.md`, `plan/fase-3.md`, `plan/fase-4.md`, `plan/fase-5.md`, `web/README.md`, `etl/README.md` y `supabase/README.md`. Fase 6 autorizada y publicada; leer plan/fase-6.md. No pedir de nuevo aprobación de fase.
El proyecto nuevo está en esta carpeta; `../uagrm-mapa` es una versión anterior y no forma parte de esta implementación.

## Tecnología acordada

Supabase: PostgreSQL 17, PostGIS, pgRouting, Auth y Storage `fotos`.
Web: React, Vite, TypeScript, react-leaflet, Tailwind CSS, supabase-js y PWA.
ETL: Python, geopandas, pyogrio, psycopg y python-dotenv.
ArcMap: digitalización y plano. Cloudflare Pages: publicación en Fase 6.

## Reglas

- No modificar ni eliminar archivos de `docs/` ni `datos/`.
- No inventar coordenadas de oficinas. `unidad` no tiene geometría; `ambiente` sí.
- `ambiente_referencia.shp` no se importa como ambientes reales.
- Mantener las 98 carreras en el directorio; mostrar provincia como texto sin botón de mapa si no hay ambiente levantado.
- Mapa inicial en CU; selector CU, CAMPUS y VALLECITO según los polígonos entregados.
- No reutilizar las referencias geocodificadas ni las restricciones rectangulares de la versión anterior.
- Respetar tablas y columnas del modelo. Propuestas nuevas se documentan y consultan antes de SQL.
- GRUPO 10: sigla DIRCAR propuesta, pendiente de coordinación con Rectorado (2).
- Leer colores e íconos desde catálogos, no inventar una leyenda en el frontend.
- Claves de base y service_role nunca se publican ni entran al frontend.
- `.env` local; `.env.example` solo con variables vacías.
- Una fase por revisión. Commits pequeños en español. No push ni despliegue hasta indicación.

## Comandos disponibles

Desde esta carpeta: `python scripts/inspeccionar.py`.
Dependencia de inspección: `python -m pip install -r scripts/requirements-inspeccion.txt`.
Pruebas SQL: `python scripts/preparar_postgres_pruebas.py` (primera preparación) y `python scripts/probar_sql.py`.
Hay seis migraciones, seed y pruebas en `supabase/`. No se aplicaron a una cuenta Supabase remota.
ETL: `python -m unittest etl.pruebas -v`, `python scripts/probar_etl.py`, `python etl/validar.py`.
Carga propia: `python etl/cargar.py --todo --simular`; requiere DATABASE_URL local y esquema aplicado. Ver etl/README.md antes de confirmar una carga.
Rechazos para ArcMap: `python etl/exportar_rechazos.py`, tras la prueba de integración.
Web local: `cd web`, `npm ci`, `npm run dev`. Funciona sin credenciales con una copia rotulada de datos validados, generada desde SQL/ETL.
Comprobaciones en web/: `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:e2e`.
Regenerar copia desde la raíz: `python scripts/exportar_web.py`. No usa DATABASE_URL ni una cuenta externa.
Con variables VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY usa la base y la RPC buscar; no cae silenciosamente a datos locales si falla. El contrato HTTP remoto fue probado con respuestas simuladas, sin una cuenta real.
Rutas/directorio completos: 31 pruebas de datos y siete recorridos Chromium. Con Supabase llama ruta(); localmente calcula Dijkstra sobre la red real, contrastado con 14 casos SQL. Regenerar casos: `python scripts/probar_rutas_web.py`.
Referencias textuales: `python scripts/exportar_directorio.py`; las localidades nunca se convierten en puntos. Solo ambientes vinculados permiten el botón de mapa de una carrera.
La red tiene 684 vías con accesibilidad desconocida, 6 falsas y 0 verdaderas. No presentar una ruta accesible confirmada con estos datos. Las conexiones hasta nodos son aproximadas y no verifican entradas.
Fase 5 completa: GPS continuo y brújula solo por botón en Apuntar; se liberan al salir/ocultar. Administración con Auth y sesión en memoria, control de concurrencia, edición de unidad/ambiente del Grupo 10, fotos y calidad. Unidad no tiene geom ni verificado_en. PWA con copia pública, sin caché de Auth/GPS/OSM ni escrituras offline. La versión está publicada en https://sig-uagrm-grupo10.pages.dev/ con copia pública; Supabase sigue pendiente.

Pruebas de Fase 5: 46 de datos, 9 recorridos del visor, uno de administración HTTP controlada y uno de PWA de producción sin conexión. Desde web/: npm run test:admin y, tras build, npm run test:pwa. Ejecutar suites en serie por el bloqueo Vite. Desde raíz: python scripts/probar_fase5.py; seis casos geodésicos y once comprobaciones SQL/RLS. No hay ambientes reales nuevos ni pruebas con magnetómetro físico.

Publicación verificada: https://sig-uagrm-grupo10.pages.dev/; despliegue fc8c1212. Cuenta Cloudflare creada y Wrangler autorizado con scopes account:read, user:read y pages:write; sesión fuera de Git. Proyecto Pages nuevo, sin cambios en el anterior. --force fue necesario solo en pages project create para impedir la delegación a Workers; no se necesita al actualizar. npm run deploy recompila/valida/sube; npm run test:pages con SIG_URL_PUBLICADA ejecuta verificación remota. Pasaron dos recorridos remotos con CSP, instalación Chromium y copia sin red. No hay remoto GitHub ni push. Supabase y teléfono real siguen pendientes.
