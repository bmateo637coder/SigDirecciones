# UAGRM · Direcciones de carrera — Grupo 10

Aplicación con ArcGIS Maps SDK for JavaScript 4.34 de Esri: MapView, GraphicsLayer y geometrías WGS84. Incluye 43 carreras de 10 facultades, limitadas a la Ciudad Universitaria de Santa Cruz, búsqueda, filtros, fichas, GPS, imagen satelital Esri, selección de carreras que comparten referencia y enlaces de recorrido externo.

## Datos y precisión

El directorio proviene de la planilla entregada. Los responsables y estados del dato se conservaron; no se verificó su vigencia.

Se consultaron 116 páginas oficiales UAGRM el 27 de noviembre de 2026. research/official_maps.json conserva las fuentes y mapas incrustados. dist/ubicaciones.geojson contiene 43 referencias con código único: 34 del mapa de la página de carrera, 7 del mapa de facultad y 2 de otra carrera de la misma facultad Politécnica.

Son coordenadas del encuadre de los mapas publicados, no mediciones de puertas de oficinas. NIVEL distingue su procedencia y FUENTE permite auditar cada punto. La ficha conserva el módulo y piso disponibles en la planilla. No se desplazaron puntos coincidentes para simular oficinas diferentes.

## Ejecutar

Ejecuta python -m http.server 8080 --directory dist y abre http://localhost:8080. Internet es necesario para SDK y mapas. GPS requiere localhost o HTTPS y permiso del navegador.

## Abrir en ArcMap

Descomprime dist/entrega-arcmap.zip y usa Add Data para cargar direcciones_uagrm.shp. Conserva juntos SHP, SHX, DBF, PRJ y CPG. Proyección: GCS WGS 1984 (EPSG:4326). Simboliza por NIVEL y etiqueta por CODIGO. Incluye CSV y guía. Hay una copia descomprimida en entrega_arcmap.

ArcMap es el programa de escritorio para editar cartografía; el navegador ejecuta el SDK de ArcGIS. El SHP se generó y verificó con PyShp. No se creó MXD ni se verificó su apertura dentro de ArcMap.

## Intercambio y levantamiento

En ArcMap proyecta a WGS84 mediante Project y exporta mediante Features To JSON con GeoJSON activado. Usa CODIGO para vincular las fichas. El importador admite puntos, líneas y polígonos; no transforma sistemas de referencia.

Las referencias oficiales se incluyen con la aplicación. Las capas adicionales y registros GPS o manuales se guardan solo en el navegador actual como pendientes de validación. Descarga una copia antes de borrar datos del navegador. Quitar capas locales conserva las referencias oficiales. Los puntos locales tienen prioridad en la ficha.

## Alcance

El alcance es Direcciones de carrera dentro de la Ciudad Universitaria de Santa Cruz. Se excluyen sedes provinciales, El Vallecito, Hábitat y otros campus. El área de trabajo es una restricción de navegación y datos, no un deslinde catastral. Se conserva la planilla completa en research/directorio-completo.json. Los recorridos se abren en Google Maps hasta una referencia. No hay motor de rutas interiores ni realidad aumentada: requieren red de senderos, accesos y ambientes que no se encontraron en los archivos disponibles.

## Reproducir y verificar

- python scripts/research_locations.py consulta fuentes oficiales.
- python scripts/build_locations.py vincula referencias con las 43 carreras del campus.
- python scripts/package_arcmap.py genera y valida SHP y ZIP (requiere PyShp).
- python scripts/check_browser.py inicia su servidor temporal y verifica ArcGIS, búsqueda, fichas, registro sintético, persistencia, CSV y móvil (Playwright y Chrome).

Los puntos sintéticos se descartan y no forman parte del GeoJSON entregado.

Documentación: https://developers.arcgis.com/javascript/latest/references/core/layers/OpenStreetMapLayer/ y https://desktop.arcgis.com/en/arcmap/latest/tools/conversion-toolbox/features-to-json.htm
