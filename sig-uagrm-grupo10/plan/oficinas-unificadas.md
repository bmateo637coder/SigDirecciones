# Oficinas con presentación común — 0.9.1

Publicación principal: https://sig-uagrm-grupo10.pages.dev/.
Despliegue comprobado: https://751ddaa4.sig-uagrm-grupo10.pages.dev/.
Código publicado: `385bd5587e6bf692de3f8c896911f97a0944ff38`.
Fecha: 3 de diciembre de 2026.

## Resultado

Las ubicaciones registradas y las referencias interiores usan el mismo marcador azul del catálogo OFICINA: radio 7, borde 3, relleno 0,9 y sin línea discontinua. Al consultar capas, ambos tipos reciben el mismo resaltado. El estilo de GeoJSON también es común, para evitar que sobrescriba la opacidad o el borde de un solo conjunto.

El control «Oficinas de carrera y ambientes» incluye todos los puntos de oficinas de la sede. Se retiró el control adicional de referencias; categorías, leyenda, filtros y contador tratan ambas ubicaciones conjuntamente. El contador muestra oficinas de carrera en el encuadre y puntos totales de las capas activas. La ficha y los datos conservan el estado de verificación y la procedencia de cada punto.

No se movieron coordenadas, no se modificaron archivos geográficos ni se ejecutaron escrituras, migraciones o seed en MapDir. Las referencias siguen desapareciendo cuando el equipo registra una oficina real para esa carrera.

## Comprobación en la web publicada

| Sede | Oficinas dibujadas |
| --- | ---: |
| Ciudad Universitaria | 43 |
| Campus Universitario | 1 |
| El Vallecito | 4 |

Las cantidades corresponden a la base compartida al realizar esta revisión. Se verificaron el color, relleno, grosor y ausencia de trazos discontinuos de todos los marcadores. Se ocultó y reactivó la capa en cada sede, comprobando contador y leyenda. La prueba consulta además el elemento situado sobre el centro de cada marcador: ningún edificio, vía o área lo tapa. Las capturas se inspeccionaron visualmente y quedan en `salidas/web/oficinas-unificadas-{CU,CAMPUS,VALLECITO}.png` como evidencia local.

La prueba de cobertura volvió a comprobar las 98 tarjetas del directorio con botón de mapa, las diez sedes, la apertura de carreras de distintas facultades y el resaltado de las once referencias de Montero. La cobertura general y las fuentes geográficas continúan documentadas en [cobertura-completa-oficinas.md](cobertura-completa-oficinas.md).

Pasaron:

- 99 pruebas unitarias en 12 archivos, lint y TypeScript.
- Dos recorridos locales de navegador: marcador y capa comunes, categorías, filtros, selección, contador y consulta avanzada.
- Dos recorridos HTTPS con MapDir real: las tres sedes solicitadas y la cobertura de las 98 carreras. Se repitió el de las tres sedes para añadir la comprobación de marcadores sin obstrucciones; también pasó.
- Compilación de producción y validación del paquete: 31 archivos, 1.621.242 bytes sin comprimir.

Se mantuvieron el proyecto existente de Cloudflare Pages y el repositorio compartido de GitHub. No se eliminaron respaldos ni se publicaron credenciales o resultados privados de pruebas.
