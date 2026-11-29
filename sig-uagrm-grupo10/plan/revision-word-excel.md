# Revisión del Word y Excel agregados en la raíz

Fecha: 27 de noviembre de 2026. Revisión solicitada por el usuario antes de continuar la Fase 1. Los archivos originales no se modificaron.

## Word: Direcciones-de-carrera-SIG-UAGRM.docx

Se compararon los 831 párrafos, incluidos los contenidos de las tablas, con `docs/Direcciones-de-carrera-SIG-UAGRM.docx`. No hay diferencias de texto. La imagen incrustada del diagrama es idéntica por SHA-256. Las diferencias del archivo DOCX son de empaquetado o metadatos, no de contenido textual ni del diagrama.

Confirma la versión 1.1 del 26 de noviembre de 2026: 98 carreras, 18 facultades, grupo_id 10. Distingue unidad (carrera, sin geometría) de ambiente (puerta de oficina, con punto de campo). El código M236-DIRSIS es un ejemplo de convención, no un punto ya medido. Las oficinas todavía deben levantarse y verificarse.

## Excel: Directores de carrera UAGRM — Grupo 10 SIG.xlsx

Contiene las hojas Directorio carreras, Tabla unidad (import) y Facultades. Se compararon todos sus valores leídos con openpyxl contra `datos/unidad/directores_v2.xlsx`:

- Directorio carreras: 98 registros; sin diferencias de valores.
- Tabla unidad (import): 98 registros; sin diferencias de valores.
- Facultades: la única diferencia es C20, total 98 en el archivo de raíz y vacía en directores_v2.xlsx.
- Las 98 filas de Tabla unidad (import) coinciden campo por campo con `datos/unidad/unidad_carreras_grupo10.csv`.

Hay 95 responsables registrados. Faltan FAICHI-ZOO, FP-EI y FP-ELN. Tener un nombre registrado no demuestra que siga vigente: se mantienen las observaciones y estados del dato.

## Efecto en Fase 1

Estos archivos ratifican los insumos del proyecto; no requieren reemplazar ni modificar docs/ o datos/. No contienen una lista de las 22 siglas de grupos: las 18 siglas del Excel son facultades, que son unidades del grupo 9. No son los 22 equipos del enunciado.

El documento de grupo usa id 10 y deja el código del grupo como referencia genérica. Se mantiene la indicación explícita del prompt de usar DIRCAR como propuesta y señalar los códigos no confirmados. No se presentarán como códigos oficiales.
