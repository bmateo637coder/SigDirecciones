# Verificación de ubicaciones — 0.9.2

Publicado y comprobado el 3/12/2026 en https://sig-uagrm-grupo10.pages.dev/.
Despliegue: https://c17beca4.sig-uagrm-grupo10.pages.dev/.
Código: `197b83029ed4b572d16e0aa994afe8219ebb4466`.

## Alcance de cada comprobación

Las 34 oficinas GPS que el usuario confirmó en campo conservan sus coordenadas y fechas. Los otros 64 puntos tienen **verificación cartográfica**: están dentro del polígono del edificio asignado y del polígono de su sede. Este método no confirma la existencia o la posición exacta del despacho. Esa limitación se muestra en la ficha; no se asignaron fechas de campo a las referencias.

`referenciasDisponibles` recalcula ambos indicadores interiores a partir de las geometrías actuales, sin confiar en indicadores que pudiera contener el archivo fuente. Al cambiar sede o edificio, el estado puede volver a pendiente. La referencia conserva su procedencia y `referencia_aproximada=true`; `verificado_en` permanece reservado a la comprobación de campo. Las referencias desaparecen al registrar una oficina real para esa carrera.

`metodoVerificacion` comparte esta clasificación entre fichas, tooltips, filtros de mapa, directorio y consultas avanzadas. El filtro conjunto incluye ambos métodos; los filtros específicos permiten separarlos. Las condiciones de piso y teléfono siguen excluyendo valores desconocidos. La consulta por fecha sigue siendo exclusivamente de campo; se añadió el atributo «Método de verificación» para consultar la clasificación.

## Resultados comprobados en la web publicada

| Filtro del directorio | Carreras |
| --- | ---: |
| Campo o cartografía | 98 |
| Campo | 34 |
| Cartografía | 64 |
| Sin ninguna verificación | 0 |

Se comprobaron también los 43 puntos de oficinas de Ciudad Universitaria, uno de Campus y cuatro de Vallecito, con marcador común, leyenda, contador y control de capa. Ningún edificio tapa el centro de los marcadores. Se abrieron diez carreras de distintas facultades: sus fichas mostraron el método cartográfico, la validación interior y la falta de comprobación del despacho exacto. La consulta de Montero volvió a dibujar sus once referencias como resultados.

La captura `salidas/web/verificacion-cartografica-vallecito.png` se inspeccionó visualmente: los cuatro puntos aparecen dentro de sus edificios y la ficha de Biología muestra el método y su alcance. Las evidencias de navegador quedan locales e ignoradas por Git.

Pasaron 101 pruebas unitarias, lint, TypeScript, tres recorridos locales de navegador y dos recorridos HTTPS con MapDir real. El paquete de producción validado contiene 32 archivos y 1.623.366 bytes sin comprimir.

No hubo escrituras, migraciones ni seed en MapDir. No se modificaron coordenadas, originales de `docs/` o `datos/`, ni respaldos. Se mantuvieron el proyecto existente de Cloudflare Pages y el repositorio compartido de GitHub; no se publicaron credenciales.
