# Mapa UAGRM — Direcciones de carrera

Proyecto SIG INF442-SA · Grupo 10 · UAGRM, Santa Cruz de la Sierra.

Integrantes: ______________________________
Docente: _________________________________
Sigla propuesta: DIRCAR (pendiente de confirmar con Rectorado 2).

## Estado

**Revisión 0.10.0 (3/12/2026):** auditoría de sedes y fiabilidad. Se conservan todos los GPS del usuario; este confirmó que Psicología y Turismo siguen en CU. Se corrigieron filtros de edificio al cambiar sede, botones del directorio según sede/verificación, búsqueda con varias ubicaciones, consultas locales al perder internet y conservación del punto propuesto si falla guardar.

**Entrega 0.9.2 (3/12/2026):** validación geométrica del punto dentro de su edificio y sede, identificada como «Verificación cartográfica». Los filtros de mapa, directorio y consultas distinguen este método de la comprobación en campo. Se conservan las coordenadas, las fuentes y las fechas originales; la revisión cartográfica no confirma el despacho exacto. Ver [alcance y comprobaciones publicadas](plan/verificacion-cartografica.md).

**Entrega 0.9.1 (3/12/2026):** oficinas con el mismo marcador azul en Ciudad Universitaria, Campus y Vallecito. La capa, las categorías, la leyenda y el contador integran las ubicaciones registradas y las aproximadas. Las fichas conservan el estado real de verificación y no se cambian coordenadas ni registros de MapDir. Ver [revisión y publicación](plan/oficinas-unificadas.md).

**Entrega 0.9.0 (3/12/2026):** las 98 carreras tienen ubicación en el mapa: 34 oficinas GPS conservadas y 64 referencias interiores aproximadas. Se añadieron siete entornos de sede y once edificios de facultades, sin escrituras en MapDir. Las diez sedes funcionan en búsqueda, directorio, filtros y consultas entre capas. Ver [cobertura completa y fuentes](plan/cobertura-completa-oficinas.md).

**Entrega 0.8.0 (3/12/2026):** interfaz pública limpia, contador de puntos por encuadre, filtros de oficinas por edificio/piso/contacto y consultas avanzadas con rangos, selección múltiple y presencia/ausencia en otra capa. Se verificaron los 34 puntos confirmados por el usuario sin mover geometrías; las referencias documentales se muestran separadas del GPS. Ver [entrega y pendientes](plan/version-final.md) y [auditoría de ubicaciones](plan/auditoria-ubicaciones-final.json).

**Consulta pública 0.5.0:** filtros de oficinas en el mapa y filtros combinados del directorio, con actualización de datos del equipo cada 30 segundos y al volver a la página. Se conservan filtros y encuadre; un fallo mantiene los últimos datos y lo informa. Ver [funcionamiento y revisión](plan/filtros-y-actualizacion-publica.md).

**Interfaz GPS 0.4.0:** al iniciar sesión se abre **Ubicaciones GPS**. Elegir una facultad muestra las tarjetas de sus carreras para registrar o editar una oficina; guardar actualiza el mapa y el directorio. Ver [instrucciones y correcciones](plan/correccion-interfaz-gps.md).

**Registro GPS y filtros (29/11/2026):** la administración permite registrar una oficina para cada carrera con coordenadas manuales, GPS o mapa. El directorio combina búsqueda, facultad, sede, estado GPS/verificación y correo. Ver [guía de uso y revisión de errores](plan/registro-gps-y-filtros.md). No se agregaron ubicaciones inventadas ni se cambió el esquema SQL.

**Administración verificada (28/11/2026):** la cuenta del equipo ya inicia sesión en la web publicada. Pasaron guardado autorizado, protección de otros grupos y visitantes, Storage con foto temporal y cierre de sesión. Ver [evidencia real](plan/verificacion-admin-real.json). Quedan pendientes el levantamiento de oficinas y la prueba con teléfono físico.

**MapDir (28/11/2026):** esquema, seguridad y carga instalados en Supabase real. Registro público cerrado. Se conservan 98 carreras y cero oficinas inventadas. Ver [conexión y pendientes](plan/mapdir.md). Las menciones de Supabase pendiente en entregas previas son históricas.

Reinicio basado en los archivos entregados por el usuario. Fases 0 a 5 completas: estructura, revisión de insumos, SQL, ETL, visor, directorio, rutas, modo de apuntar, administración y PWA. Las seis migraciones, catálogos, funciones y seguridad pasaron 58 pruebas en PostgreSQL 17.9, PostGIS 3.7.0 y pgRouting 4.0.1 locales y aislados. El ETL aceptó 1.042 registros y reportó 15 vías con discrepancia de sede; una segunda carga no duplicó ni actualizó registros. La web tiene 50 pruebas de datos y dieciséis recorridos Chromium locales; las rutas locales se contrastan con 14 casos SQL. Publicado en https://sig-uagrm-grupo10.pages.dev/; MapDir ya cuenta con Supabase real conectado. La versión anterior permanece separada y no se usa como fuente geográfica.

Ver [la propuesta y los hallazgos](plan/fase-0.md) y [el inventario reproducible](plan/inspeccion.json).

La [entrega de Fase 1](plan/fase-1.md) resume los cambios y límites de la prueba. La [guía de Supabase](supabase/README.md) detalla el orden de ejecución y el cierre del registro público.

La [entrega de Fase 2](plan/fase-2.md) detalla los rechazos y las pruebas; la [guía ETL](etl/README.md) explica cómo simular, cargar, validar y revisar las vías en ArcMap. Las 98 carreras están contempladas, pero las oficinas siguen pendientes de coordenadas reales.

La [entrega de Fase 3](plan/fase-3.md) y la [guía del visor](web/README.md) explican la aplicación local. Para abrirla desde esta carpeta:

```powershell
cd web
npm ci
npm run dev
```

Abrir la dirección que imprime Vite, normalmente http://127.0.0.1:5173. La copia local permite revisar sin configurar Supabase. Para probar la búsqueda, usar CU-E001 o FAICHI-ZOO; el segundo resultado indica que su oficina no tiene ubicación levantada.

La [entrega de Fase 4](plan/fase-4.md) incorpora el directorio con 98 carreras y las rutas entre puntos de la red. «Cómo llegar» usa una geometría real, con accesos aproximados rotulados. El modo accesible informa que la fuente aún no tiene vías confirmadas; las referencias textuales no se convierten en oficinas.

La [entrega de Fase 5](plan/fase-5.md) agrega GPS/brújula, acceso con Supabase Auth, edición del Grupo 10, fotos, control de calidad y PWA con capas públicas sin conexión. Para probar la PWA: `npm run build` y `npm run preview` desde `web/`. La administración necesita una cuenta Supabase propia; la revisión local sigue sin requerir credenciales. No se inventaron ubicaciones de oficinas.

La [Fase 6](plan/fase-6.md) publicó el sitio en **[Mapa UAGRM](https://sig-uagrm-grupo10.pages.dev/)**. Pasaron 48 pruebas de datos, cuatro de empaquetado, dos de Pages local y las mismas dos pruebas sobre HTTPS público. Esa entrega inicial usaba la copia pública de lectura; MapDir ya está conectado. Sigue pendiente la comprobación en teléfono físico.

La [revisión de errores del 28 de noviembre](plan/revision-errores-2026-11-28.md) corrige carga lenta, almacenamiento bloqueado y estados de GPS y consultas canceladas. En esa revisión Supabase todavía estaba pendiente; consultar el estado actual al inicio de este documento.

## Arquitectura acordada

- ArcMap: digitalización de capas y plano cartográfico.
- Supabase: PostgreSQL 17, PostGIS, pgRouting, autenticación y fotos.
- Web: React + Vite + TypeScript, Leaflet, Tailwind CSS y PWA.
- ETL: Python, geopandas, pyogrio, psycopg y python-dotenv.
- Publicación: Cloudflare Pages con HTTPS.

La capa `unidad` contiene las carreras y sus responsables, sin geometría. La ubicación de cada oficina pertenece a `ambiente` y requiere levantamiento real. El directorio incluirá las 98 carreras; las provinciales no se dibujarán sin geometría. El mapa iniciará en Ciudad Universitaria y permitirá seleccionar las sedes CU, CAMPUS y VALLECITO.

## Revisar los archivos

En PowerShell:

```powershell
Set-Location 'D:\A_tareas_u_MATEO\proyecto SIG\sig-uagrm-grupo10'
python -m pip install -r scripts/requirements-inspeccion.txt
python scripts/inspeccionar.py
Get-Content -Encoding UTF8 plan/fase-0.md
```

La inspección lee los insumos y genera archivos únicamente en `plan/`. No modifica `docs/` ni `datos/`.

## Configuración y etapas siguientes

`.env.example` enumera las variables necesarias, sin credenciales. Copiar a `.env` solo cuando se configure la conexión; la clave de base nunca usa el prefijo `VITE_`.

Fases: 1 SQL y pruebas; 2 ETL; 3 mapa, capas y búsqueda; 4 directorio y rutas; 5 brújula, administración y PWA; 6 publicación y validación final. Cada fase requiere revisión antes de la siguiente, según el prompt entregado.

Para revisar Fase 1 localmente: `python scripts/preparar_postgres_pruebas.py` y después `python scripts/probar_sql.py`. Los binarios se descargan a salidas/ y no se instalan globalmente. El corredor no usa DATABASE_URL.

No hay pasos manuales de Supabase o Cloudflare necesarios para revisar Fase 4 localmente. Al preparar una cuenta Supabase propia, desactivar el registro público antes de seguir el orden SQL de la guía. Los comandos web `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test` y `npm run test:e2e` están disponibles en web/.

Los datos OSM requieren atribución visible: © colaboradores de OpenStreetMap (ODbL).
