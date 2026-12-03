# Entrega revisada 0.8.0 — 3/12/2026

El visor público prioriza búsqueda, capas y filtros. La instalación, versión, actualización y captura offline siguen disponibles en **Opciones**, sin avisos permanentes encima del mapa. **Datos** permite consultar el estado de lectura o actualizar manualmente; la actualización automática continúa cada 30 segundos. Los menús se cierran al pulsar fuera o Escape.

## Ubicaciones reales y referencias

El usuario confirmó que comprobó sus 34 oficinas en campo y olvidó marcar la casilla. Se completó `verificado_en` con la fecha de su confirmación, **3/12/2026**, conservando las fechas existentes si las hubiera. No se afirma que esta sea la fecha original de la visita. Se conservaron exactamente las geometrías, nombres, códigos y demás datos; únicamente se completaron la verificación y 30 vínculos vacíos a edificios cuyos polígonos contienen inequívocamente el punto.

Cuatro puntos del usuario quedan fuera de los polígonos de edificios disponibles: Comercio Internacional, Farmacia, Ofimática e Ingeniería Industrial. Se conservaron porque el usuario pidió no alterar sus coordenadas. Una discrepancia con la huella cartográfica no permite decidir por sí sola si está mal el GPS o el polígono.

Las carreras sin GPS reciben una **referencia aproximada** únicamente cuando el módulo documental se identifica en la cartografía. Son puntos interiores calculados con `representative_point`, fuera de huecos/patios. No se insertan ambientes ficticios en MapDir, no se mezclan con las oficinas verificadas ni se usan como destino exacto de oficina. La referencia desaparece automáticamente si se registra una oficina real de esa carrera, o si deja de corresponder al edificio disponible.

El módulo 244 se correlaciona con `CU-E001` porque el original `export.geojson` contiene la relación OSM `3366925` con `addr:housenumber=244`, operador UAGRM y exactamente la misma geometría que ese edificio de MapDir. La [FCET](https://www.uagrm.edu.bo/facultades/fcet) y la [carrera de Alimentos](https://www.uagrm.edu.bo/carreras/fcet-cial) también publican la dirección Módulo 244. Esta correlación documenta el edificio de referencia; no verifica sus oficinas interiores.

El inventario y los pendientes detallados están en [auditoria-ubicaciones-final.json](auditoria-ubicaciones-final.json). Las carreras provinciales sin planos, las referencias genéricas de Vallecito y las direcciones sin módulo identificable conservan su referencia textual. No se colocan en otro campus para completar una cantidad.

## Consulta pública

- Contador en la esquina del mapa: puntos dentro del área visible, oficinas GPS, referencias aproximadas y total de puntos en capas activas. Cambia al mover el mapa, filtrar, ocultar capas o recibir datos nuevos. No cuenta dos veces una referencia del cruce resaltada encima de su capa.
- Filtros de oficinas combinables por texto, facultad, edificio, verificación, teléfono y rango de piso. Un piso desconocido no equivale a planta baja.
- Consulta por atributos con Y/O, rangos inclusivos, selección de varios valores y «no contiene». Los desplegables muestran conteos según las demás condiciones.
- Cruces espaciales o por edificio con al menos uno, ninguno o todos los elementos de referencia. «Todos» con un conjunto vacío no produce coincidencias. Las referencias pueden resaltarse con trazo naranja sin duplicar el contador.
- Se mantienen encuadre, exportación GeoJSON, limpieza, actualización pública y protección de borradores administrativos.

## Operaciones y comprobación

La instantánea previa privada está en `salidas/revision-final/estado-inicial.json`, fuera de Git. El script `scripts/revisar_oficinas_final.py --aplicar` fue una operación acotada ya realizada: no repetirla. Rechaza cambios concurrentes respecto de esa instantánea. `--referencias` solo consulta MapDir en una transacción de lectura y regenera referencias documentales.

No hubo migraciones, seed, oficinas ficticias nuevas ni modificaciones de originales o respaldos. La evidencia técnica de la entrega se registra en `verificacion-version-final.json`. El enlace principal sigue siendo https://sig-uagrm-grupo10.pages.dev/.
