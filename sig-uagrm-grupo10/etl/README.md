# ETL — Fase 2

Carga directa a PostgreSQL con el modelo de `supabase/`. ArcMap mantiene la edición de capas; este proceso lee sus SHP y convierte códigos a claves internas. No genera coordenadas de direcciones de carrera.

## Preparación

Desde la raíz del proyecto, con Python 3.14 (entorno comprobado):

```powershell
python -m pip install -r etl/requirements.txt
python etl/validar.py
python -m unittest etl.pruebas -v
python scripts/probar_etl.py
```

La integración requiere los binarios aislados preparados mediante `python scripts/preparar_postgres_pruebas.py`. Crea y elimina su propia base temporal, se conecta solo a loopback y no consulta DATABASE_URL. No prueba los servicios HTTP Auth/Storage de Supabase.

Para cargar una base propia, aplicar primero las seis migraciones y el seed según `supabase/README.md`. Configurar DATABASE_URL en `.env` local con una conexión PostgreSQL de administración: no sirve una clave pública de Supabase. El código no imprime la cadena de conexión.

```powershell
python etl/cargar.py --todo --simular --reporte salidas/etl/simulacion.json
python etl/cargar.py --todo --reporte salidas/etl/carga.json
python etl/validar.py --base --reporte salidas/etl/calidad-base.json
```

`--simular` ejecuta las mismas reglas y revierte las filas de todo el plan. PostgreSQL puede avanzar secuencias incluso al revertir; no usarla para exigir IDs consecutivos. Resumen y reporte muestran lo que habría cambiado. Código de salida 0: sin rechazos; 1: carga parcial con filas rechazadas detalladas; 2: error fatal, revierte todo el plan. Un error al escribir el reporte después del commit no revierte una carga ya confirmada. El reporte se debe ubicar en una carpeta escribible.

## Orden y conversiones

`--todo` carga 18 facultades (grupo 9), 98 carreras (grupo 10), sedes, edificios, áreas, vías y puntos (grupo 10). Omite expresamente las 17 referencias de ambiente. `ubicacion_direcciones.csv` es información textual para el directorio, sin geometría y sin una columna equivalente en el modelo de unidad: no se transforma en oficina ni se inventa una columna.

Para cargas individuales:

```powershell
python etl/cargar.py --capa unidad --archivo datos/unidad/facultades.csv --grupo 9
python etl/cargar.py --capa unidad --archivo datos/unidad/unidad_carreras_grupo10.csv --grupo 10
python etl/cargar.py --capa ambiente --archivo salidas/campo/ambiente.shp --grupo 10 --simular
```

Los encabezados se reconocen sin distinguir mayúsculas. Se mapean TIPO a tipo_*, SEDE, EDIFICIO y UNIDAD a sus IDs; una clave desconocida se rechaza. PADRE de carrera se deduce del prefijo; facultades y otros padres deben existir antes de sus hijos. En archivos propios, GRUPO de la fila prevalece sobre `--grupo`. Las capas originales OSM siempre se atribuyen al grupo 10, con VERIFICADO nulo; se rechaza otro grupo. Una recarga OSM no sobrescribe registros que ya tengan verificado_en.

S/N se convierten a true/false; vacío permanece NULL. ALIAS/SERVICIOS admiten arreglos PostgreSQL con comillas y escapes o listas separadas por `;`. DESCRIP → descripcion, RESPONSABL → responsable, CARGO → cargo_responsable, VERIFICADO → verificado_en; fechas ISO AAAA-MM-DD. Los campos EXT_AGENTE, EXT_KG y EXT_VENCE se traducen a los campos extintor_*. El código fuente contiene la lista completa de columnas permitidas.

Se ignoran OSM_ID, OSM_TIPO, AREA_M2, LONG_M y otros campos ajenos al modelo. La base calcula áreas, longitudes, centros y nodos. Los 88 edificios sin NOMBRE reciben su CODIGO como etiqueta provisional, con advertencia; nunca un nombre inventado. ACCESO vacío usa `publico`, valor por defecto del modelo, con advertencia de falta de verificación.

El CRS debe estar declarado. Se reproyecta a EPSG:4326 si procede. Polygon pasa a MultiPolygon; geometrías inválidas, vacías, 3D o de tipo incorrecto se rechazan. No hay make_valid, snapping, recorte ni movimiento automático. Las sedes se validan mediante las reglas SQL. Ambas ocurrencias de un código repetido se rechazan.

La carga usa COPY a una tabla temporal y upsert por CODIGO. Los errores de restricciones se aíslan con savepoints y división del lote; las otras filas se confirman. Las reglas y triggers siguen activos. Una recarga con los mismos valores cuenta sin_cambios. Los archivos se tratan como registros completos: una celda vacía puede borrar un valor anterior; revisar la simulación antes de sustituir un levantamiento.

## Oficinas y pruebas

Para ambientes reales son necesarios CODIGO, NOMBRE, TIPO y geometría Point 2D; se recomienda UNIDAD, EDIFICIO, SEDE, PISO, REFERENCIA y VERIFICADO. Usar códigos del catálogo, p. ej. OFICINA. Si se declara edificio se controla piso y distancia máxima de 10 m. `ambiente_referencia.shp` está bloqueado y no sustituye el levantamiento de campo.

El ejemplo está en `etl/ejemplos/ambiente_prueba.geojson`, fuera del flujo real. Se eligió esa carpeta para respetar la prohibición de modificar datos/, aunque el prompt proponía datos/prueba/. Sus tres puntos alrededor de (0,0) son arbitrarios, no corresponden a la universidad y solo ejercitan el formato. El CLI exige ambos indicadores:

```powershell
python etl/cargar.py --capa ambiente --archivo etl/ejemplos/ambiente_prueba.geojson --permitir-pruebas --simular
```

La prueba de integración utiliza otros tres puntos sintéticos dentro de un polígono de edificio cargado, verifica relaciones, actualizaciones y rechazos, y los revierte antes de salir. Ninguno se conserva como oficina.

## Diagnóstico y ArcMap

`validar.py` sin conexión revisa códigos, geometrías, nombres y módulos textuales ausentes. `--base` abre una transacción de solo lectura y reporta duplicados, geometrías inválidas, componentes de vías por sede, vías secundarias, puntos fuera de edificio, entradas a más de 2 m de la red y atributos desconocidos. No certifica accesibilidad ni corrige datos.

En la prueba original: 1.042 aceptados y 15 vías rechazadas por discrepancia de sede. La recarga produjo 1.042 sin cambios. Quedan 98 carreras sin ambiente y 684 vías aceptadas con accesibilidad desconocida. Las sedes separadas no implican por sí mismas un error de conectividad.

Para revisar los rechazos sin tocar originales:

```powershell
python etl/exportar_rechazos.py --reporte salidas/etl/primera-carga.json
```

Añadir `salidas/etl/rechazados_arcmap/via.shp` junto con sede.shp y via.shp originales en ArcMap. Las geometrías exportadas son copias exactas de las 15 rechazadas; el motivo y CODIGO están en el JSON. Revisar límites y asignación con el responsable de la capa. No editar originales aquí ni resolverlo borrando SEDE.

Documentación de las APIs utilizadas: [COPY de psycopg](https://www.psycopg.org/psycopg3/docs/basic/copy.html), [transacciones y savepoints](https://www.psycopg.org/psycopg3/docs/basic/transactions.html), [lectura GeoPandas](https://geopandas.org/en/stable/docs/reference/api/geopandas.read_file.html).
