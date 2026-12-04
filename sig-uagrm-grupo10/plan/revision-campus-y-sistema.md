# Revisión de Campus y del sistema — 0.10.0

Revisión: 3–4 de diciembre de 2026.

## Alcance e inventario

Se revisaron las sedes, las ubicaciones de las carreras, los filtros, el directorio, la búsqueda, la consulta de capas y el editor de administración. MapDir se consultó en una transacción de solo lectura; no se ejecutaron migraciones, seed ni escrituras de oficinas.

La auditoría conserva los 34 GPS originales del equipo, todos en Ciudad Universitaria, sin diferencias respecto de la instantánea anterior. La aplicación complementa esas oficinas con 64 referencias cartográficas: son ubicaciones dentro de edificios de las capas disponibles, y no comprobaciones de la oficina exacta en campo.

El inventario mostrado queda en 43 ubicaciones de carrera en Ciudad Universitaria, una en Campus, cuatro en El Vallecito y 50 en las otras siete sedes. La ubicación de Campus corresponde a la referencia de Derecho en el módulo 185. Estos números describen el inventario del proyecto, no un censo completo de las oficinas físicas de la universidad.

Las páginas institucionales de [Psicología](https://www.uagrm.edu.bo/carreras/fh-cps) y [Turismo](https://www.uagrm.edu.bo/carreras/fh-cgt) mencionan los módulos 145 y 151. Las capas los sitúan en Campus. El usuario confirmó que sus GPS de Ciudad Universitaria corresponden a las oficinas actuales de ambas carreras. Por ello se conservaron esos puntos y no se publicaron ubicaciones alternativas en Campus. Las discrepancias se documentan en `campus-fuentes.json`; las referencias adicionales solo aparecen en fixtures de pruebas.

Cuatro GPS del equipo no quedan dentro de las huellas de edificios disponibles: FCEE-CI, FCFB-FAR, FP-OFI y FCET-IND. Se conservaron sin desplazarlos: las huellas y la asociación administrativa de edificios pueden necesitar una revisión de campo.

## Correcciones

- Cambiar de sede limpia el filtro de edificio anterior, evitando que un identificador oculto deje el mapa sin resultados.
- Las selecciones múltiples de las consultas conservan sus opciones visibles, con cantidad cero cuando no están presentes en la sede elegida. Así no quedan condiciones activas ocultas al usuario.
- El directorio y el buscador reconocen los GPS reales y admiten varias ubicaciones documentadas de una carrera sin ocultar unas con otras. Cada botón respeta la sede y el método de verificación elegidos.
- La búsqueda por código, nombre o responsable conserva el resultado de la carrera aunque ya tenga ambientes vinculados. El cliente combina esas unidades públicas cargadas con los resultados del servidor, sin duplicar identificadores ni asignarles coordenadas.
- La búsqueda, las consultas de proximidad y las rutas aprovechan los datos ya cargados cuando se pierde internet sin recargar la página.
- Un error al guardar en el editor avanzado conserva el punto propuesto y sus atributos para volver a intentarlo.
- Cancelar la actualización de datos libera el indicador de actividad.
- El contador del mapa identifica ubicaciones de carrera, ya que cuenta puntos visibles y no necesariamente carreras únicas.
- El resumen inferior también usa la etiqueta «Ubicaciones de carrera», coherente con el contador principal y válida para una o varias ubicaciones.

## Validación

- 105 pruebas unitarias aprobadas en 12 archivos, con comprobaciones de búsqueda sin red y búsqueda de carreras con GPS.
- 28 casos públicos del visor comprobados mediante la suite completa y repeticiones dirigidas. Tres casos extensos agotaron inicialmente el límite de 45 segundos y pasaron al repetirse con más margen. El caso nuevo de búsqueda detectó la omisión de carreras con GPS y pasó después de corregirla. La última repetición de búsqueda, directorio, selección múltiple y rutas aprobó sus cinco casos.
- 12 casos de administración comprobados entre la suite y las repeticiones dirigidas: sesión, permisos de edición, rechazo de puntos exteriores, borradores, fallo de guardado, actualización automática y cruces entre capas. Se corrigieron fixtures que no contemplaban las referencias públicas y un registro de prueba sin versión de actualización. Las escrituras se interceptan en un servidor simulado, sin escribir en MapDir.
- TypeScript y ESLint aprobados. Auditoría de dependencias de producción: cero vulnerabilidades reportadas por npm.
- Compilación y paquete de publicación aprobados: 32 archivos. Las credenciales y las bases locales no forman parte del paquete.
- La auditoría SQL de solo lectura conservó los 34 GPS originales y no encontró puntos asociados a una sede geométricamente incompatible.

La primera publicación `8450308f` aprobó los cuatro casos HTTPS contra MapDir: las tres sedes principales, cobertura de las 98 carreras y métodos de verificación, cabeceras y búsqueda, y lectura sin internet. La revisión visual posterior ajustó únicamente el rótulo del resumen inferior.

## Publicación definitiva

- Fecha: 4 de diciembre de 2026; versión 0.10.0.
- Sitio principal: https://sig-uagrm-grupo10.pages.dev/.
- Despliegue: https://065662b1.sig-uagrm-grupo10.pages.dev/.
- Código publicado: `11b7d09d23a34cc06f5bd76a0f6ce1649fba132d`, sincronizado en `origin/main` desde la raíz compartida.
- Paquete final: 32 archivos, 1.624.810 bytes sin comprimir; recompilación aprobada.
- La repetición HTTPS del caso de Ciudad Universitaria, Campus y El Vallecito pasó sobre el sitio principal después del último ajuste. Se inspeccionó además la captura publicada de Campus, con el contador y el resumen coherentes.

No se cambiaron coordenadas ni registros de MapDir, no se repitió SQL de instalación y no se eliminaron respaldos ni se modificaron los documentos o datos originales.
