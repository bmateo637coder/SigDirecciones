# Fase 2 — ETL y diagnóstico espacial

Entrega: 27 de noviembre de 2026. Fase autorizada por el usuario al solicitar continuar después de la Fase 1.

## Resultado

Se implementaron el cargador SHP/CSV/GeoJSON, las conversiones del modelo y los reportes de calidad. La prueba completa usa PostgreSQL 17 aislado con las migraciones existentes; no requiere una cuenta externa. La web corresponde a las fases siguientes y aún no está implementada.

| Fuente | Leídos | Insertados | Rechazados |
| --- | ---: | ---: | ---: |
| Facultades | 18 | 18 | 0 |
| Carreras | 98 | 98 | 0 |
| Sedes | 3 | 3 | 0 |
| Edificios | 193 | 193 | 0 |
| Áreas | 39 | 39 | 0 |
| Vías | 705 | 690 | 15 |
| Puntos de interés | 1 | 1 | 0 |
| Total | 1.057 | 1.042 | 15 |

Las 17 referencias sin código se excluyen expresamente. No hay oficinas reales cargadas: las 98 carreras quedan como unidades sin punto. No se trasladaron ubicaciones de la versión anterior.

La recarga produce 0 insertados, 0 actualizados, 1.042 sin cambios y los mismos 15 rechazos. La simulación revierte las filas de todo el plan. No se modificaron migraciones ni columnas del modelo.

## Hallazgos para corregir en cartografía

Las vías CU-V001, CU-V061, CU-V113, CU-V114, CU-V115, CU-V119, CU-V120, CU-V121, CU-V122, CU-V123, CU-V206, CU-V217, CU-V228, CAMPUS-V002 y CAMPUS-V153 fueron rechazadas porque su sede declarada no coincide con el punto sobre su geometría usado por la regla SQL. El ETL no borra SEDE ni mueve geometrías para aceptarlas.

Se genera una copia de esas 15 vías en `salidas/etl/rechazados_arcmap/via.shp`, con PRJ y CPG originales, para superponerla a las sedes en ArcMap. Se comprueba igualdad geométrica exacta con el original. Los motivos por registro quedan en el reporte y en [la evidencia](verificacion-fase-2.json).

La red aceptada tiene 558 nodos: CAMPUS presenta un componente de 174 nodos; VALLECITO uno de 38; CU presenta 10 componentes de 314, 12, 3, 3, 3, 2, 2, 2, 2 y 2 nodos. Estas cifras describen las 690 vías aceptadas; difieren de la inspección inicial de las 705 porque los rechazos pueden fragmentar la red. No se promete conectividad ni accesibilidad completas. Hay 684 vías aceptadas con accesibilidad desconocida y 180 edificios sin número de pisos.

Los 88 edificios sin nombre usan su código como etiqueta provisional, con advertencia. Las 39 áreas usan el valor de acceso predeterminado `publico`, sin afirmación de verificación en campo. Siguen pendientes los ocho módulos textuales ausentes en edificio.shp y las tres carreras sin responsable descritas en Fase 0.

## Archivos y decisiones

- `etl/cargar.py`: CLI, orden de fuentes, traducción de claves, COPY temporal, upsert, savepoints, resumen y motivos por fila.
- `etl/comun.py`: lectura, listas, S/N, enteros, fechas, CRS y geometrías; protección de salidas contra docs/ y datos/.
- `etl/validar.py`: validación de fuentes y reporte de solo lectura en base.
- `etl/exportar_rechazos.py`: copia SHP de geometrías rechazadas para ArcMap.
- `etl/ejemplos/ambiente_prueba.geojson`: tres puntos arbitrarios alrededor de (0,0), rotulados sintéticos, bloqueados por CLI salvo simulación explícita. No representan ninguna oficina ni sede. Se ubican fuera de datos/ para respetar su inmutabilidad.
- `etl/pruebas.py` y `scripts/probar_etl.py`: pruebas de conversiones, carga real, rechazos y reversión en una base local temporal que se elimina al terminar.

Los archivos de entrada se tratan como registros completos, no parches. Las recargas originales OSM no sobrescriben una verificación de campo posterior. Un fallo fatal revierte todo el plan; los rechazos por fila permiten confirmar el resto y devuelven código de salida 1. Las secuencias PostgreSQL pueden avanzar incluso en simulación. Ver las instrucciones y límites en [etl/README.md](../etl/README.md).

## Verificación reproducible

```powershell
python -m pip install -r etl/requirements.txt
python -m unittest etl.pruebas -v
python scripts/probar_etl.py
python etl/validar.py
python scripts/inspeccionar.py
```

Se comprobaron seis pruebas unitarias y 19 comprobaciones adicionales de integración, además de las aserciones de carga completa, simulación, idempotencia, grupo de facultades/carreras y ausencia de oficinas reales. La evidencia resumida está en `plan/verificacion-fase-2.json`; los reportes detallados y la copia ArcMap se regeneran en salidas/, excluida de Git. Las huellas SHA-256 de los 40 insumos coinciden con Fase 0.

No se cargó Supabase remoto, no se publicó ni se hizo push. No se ejecutaron build/lint/tsc de frontend porque la web todavía no existe.

## Revisión de fase

La siguiente etapa es Fase 3: mapa, capas, leyenda y búsqueda. AGENTS.md y el prompt adoptado piden detenerse al final de cada fase para revisión. Los problemas de cartografía se presentan como pendientes explícitos y no se resuelven inventando datos.
