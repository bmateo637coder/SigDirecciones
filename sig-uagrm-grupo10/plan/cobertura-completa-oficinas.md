# Cobertura completa de las direcciones — versión 0.9.0

El usuario autorizó completar las ubicaciones de forma aproximada para terminar el proyecto, dentro de edificios de cada facultad, y pidió retirar los mensajes de simulación. La interfaz usa «ubicación aproximada» y conserva «verificado en campo» exclusivamente para los registros confirmados por el usuario. No se presenta una estimación como medición GPS ni se borra su procedencia técnica.

## Inventario

Las 98 carreras tienen acceso al mapa: 34 oficinas GPS existentes y 64 puntos de referencia. Se conservan las coordenadas y verificaciones de las oficinas reales. Las referencias desaparecen si se registra una oficina real para la misma carrera.

El visor contiene diez sedes: CU, Campus, Vallecito, Hábitat, Chiquitana, Ichilo, Valles Cruceños, Chaco, Noreste y Norte. Cada sede mantiene su propio encuadre. No se colocan carreras provinciales en Ciudad Universitaria ni en centros de población genéricos.

Las 64 referencias están estrictamente dentro de un edificio y dentro de su sede. Se distribuyen con cuatro metros de separación mínima entre referencias y respecto de GPS existentes dentro del mismo edificio, evitando patios y huecos. Las cinco referencias de M244 ya no están apiladas en una sola coordenada. Esto no localiza el despacho exacto dentro del módulo.

## Fuentes y decisiones

Se consultaron los mapas incrustados en las páginas oficiales de las facultades de [Hábitat](https://www.uagrm.edu.bo/facultades/fchda), [Chiquitana](https://www.uagrm.edu.bo/facultades/faichi), [Ichilo](https://www.uagrm.edu.bo/facultades/fini), [Valles Cruceños](https://www.uagrm.edu.bo/facultades/fivc), [Chaco](https://www.uagrm.edu.bo/facultades/fich), [Noreste](https://www.uagrm.edu.bo/facultades/fine) y [Norte](https://www.uagrm.edu.bo/facultades/finor). Se extrajo el marcador del lugar, sin confundirlo con el centro de encuadre.

La cartografía complementaria incorpora siete entornos de sede y once edificios. Los identificadores OSM, geometrías, fuentes y métodos quedan en [cartografia-complementaria.json](cartografia-complementaria.json). En Hábitat, Ichilo, Chaco y Norte se usaron perímetros OSM. En Chiquitana y Valles, el entorno de consulta se deriva de los edificios universitarios identificados; no es una delimitación catastral. En San Julián también es un entorno aproximado de consulta.

Las cubiertas de los bloques de Camiri y San Julián no estaban dibujadas en OSM: se digitalizaron de forma aproximada sobre Esri World Imagery a zoom 17. Se eligieron alas cubiertas visibles y se excluyeron los patios. La transformación de píxeles a coordenadas, las referencias de imagen y la atribución están registradas en el mismo archivo. No se publican los mosaicos de imagen descargados.

La página de [Ingeniería Agrícola de Montero](https://www.uagrm.edu.bo/carreras/fca-ingenieria-agricola-montero) da la dirección Av. Circunvalación Noroeste, pero su mapa incrustado apunta al complejo industrial de Guabirá. Ese marcador fue descartado. Para completar el proyecto se asignó una referencia aproximada en el edificio universitario del entorno de Montero, compartido en la visualización con FINOR. No está comprobado que el despacho de Agrícola ocupe ese edificio; la asignación es estimada y conserva la facultad FCA en el directorio.

Las posiciones de Agrimensura y Electrónica continúan como referencias aproximadas del edificio de Politécnica M202. Esto no cambia la referencia documental M219 ni afirma que ambos códigos sean equivalentes. Los cuatro puntos del usuario fuera de las huellas disponibles permanecen intactos por su instrucción expresa de conservar el GPS original.

## Datos, interfaz y actualización

`scripts/completar_referencias_oficinas.py` consulta MapDir con una transacción **READ ONLY** y genera `web/public/datos/referencias-modulos.json`. No ejecuta migraciones, seed ni INSERT/UPDATE/DELETE. El archivo contiene la capa de puntos y `capas_complementarias`; los originales de `docs/` y `datos/` no se modifican. Los generadores anteriores quedan conservados como historial, pero no deben utilizarse para regenerar la entrega final.

La cartografía complementaria se integra solo en la consulta pública. El editor y el refresco de Supabase reciben la base original. Se usan identificadores negativos y códigos estables; si la base incorpora una sede o edificio del mismo código, se prefiere el registro real y se remapean los vínculos. Los puntos de referencia nunca se convierten en ambientes editables de MapDir.

El directorio tiene botón de mapa para cada carrera; sus filtros por sede y estado incluyen las referencias. La búsqueda principal abre directamente el punto de una carrera y también encuentra los edificios complementarios. Las consultas por atributos y relaciones entre capas incluyen las ubicaciones aproximadas; «solo resultados» las dibuja cuando coinciden. Los filtros de verificación, piso y teléfono no inventan datos faltantes.

El contador distingue GPS y aproximadas, respeta filtros, capas y encuadre, y no duplica los resaltados de consulta. La leyenda y las fichas no contienen avisos de simulación. Las fuentes, los métodos y las asignaciones estimadas permanecen accesibles en los datos del proyecto.

## Validación final

Publicación principal: https://sig-uagrm-grupo10.pages.dev/. Despliegue comprobado: https://21db5d8b.sig-uagrm-grupo10.pages.dev/, código `2c8b904a8dbd9f771d520fe20ce70517d5ce5fea`. GitHub usa la raíz compartida y `main`; Pages conserva su proyecto existente y rama de producción `master`.

Pasaron 99 pruebas unitarias, siete del empaquetado, lint, TypeScript y la compilación. Los 26 recorridos del visor quedaron comprobados: 23 pasaron en la ejecución completa y tres se adaptaron al nuevo inventario/selector y pasaron en una ejecución específica. Se comprobó además, mediante SQL de solo lectura, que las 34 geometrías del usuario siguen iguales y las 34 fechas de verificación continúan presentes.

Los tres recorridos HTTPS de Pages pasaron con MapDir real. La prueba de cobertura verificó 98 tarjetas con botón de mapa y diez sedes; abrió diez carreras repartidas entre las facultades y comprobó ficha, contador, ausencia de ruta exacta y consulta de las once referencias de Montero. La inspección visual encontró y corrigió un aviso incorrecto de coincidencias ocultas y un resaltado que no se renovaba; después se repitió esa prueba en el despliegue final y se comprobaron los once puntos azules y la ausencia del aviso. La captura privada queda en `salidas/web/cobertura-98-oficinas.png`.

La evidencia resumida está en [verificacion-cobertura-oficinas.json](verificacion-cobertura-oficinas.json). No se borraron respaldos ni se modificaron originales. No hubo cambios de esquema, seed ni escrituras de oficinas en MapDir.
