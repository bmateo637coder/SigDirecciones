# Revisión de fiabilidad — 0.6.1

Esta revisión sigue los recorridos del visitante y del editor: búsqueda → capas y fichas, y administración → borrador → escritura → actualización pública. No cambia el esquema de MapDir ni sus datos.

## Fallos y mejoras

### Clasificación de oficinas

El registro GPS seleccionaba todos los ambientes del Grupo 10 vinculados a una carrera. Un aula podía hacer que la tarjeta mostrara «Editar ubicación GPS» y abrirse como si fuera la dirección. El fallo se reprodujo en Chromium con una respuesta HTTP aislada: la tarjeta de Sistemas mostraba ese texto teniendo únicamente un aula.

El administrador y el directorio ahora comparten `esOficinaCarrera`: ambiente de tipo OFICINA, Grupo 10, geometría Point y unidad vinculada de tipo carrera. La función resuelve también el ID del catálogo si falta el código de tipo enriquecido. La actualización de oficinas aplica la misma comprobación antes de intentar una escritura. Un aula permanece disponible como infraestructura y no se convierte en oficina.

### Borradores y operaciones en curso

El cambio de carrera ya pedía confirmar un descarte, pero la navegación general, las pestañas administrativas, la recarga manual y el cierre de sesión podían desmontar un formulario sin esa protección. La recarga manual también podía cambiar el registro original usado para el control de concurrencia mientras se conservaban valores sin guardar.

La protección común cubre GPS, editor de atributos y fotos. Cancelar una salida conserva los valores y el archivo seleccionado; confirmar el descarte permite continuar. Durante un guardado o una subida se bloquean los controles de navegación, selección, recarga y cierre de sesión. El aviso indica que debe esperarse a que termine la operación. Después de un fallo el borrador continúa disponible. Una recarga manual confirmada restablece el formulario únicamente después de recibir los datos nuevos.

El formulario también se bloquea mientras se recargan datos para impedir que una respuesta reemplace texto introducido durante la espera. El mapa de edición bloquea clics y arrastre durante operaciones y después de guardar, hasta pulsar **Editar esta ubicación**. Un fieldset deshabilitado por sí solo no desactiva los controles de Leaflet.

Se añade protección nativa al recargar o cerrar el navegador mientras hay cambios o una operación pendiente. El evento se registra solo durante ese estado. Esta protección depende del navegador y no sustituye **Guardar ubicación** o **Guardar cambios**; especialmente en móviles, cerrar el navegador desde el administrador de aplicaciones puede no generar el aviso. Referencia: [beforeunload en MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeunload_event). Los borradores permanecen en memoria: no se almacenan contraseñas, archivos ni GPS del visitante en localStorage.

### Búsqueda

El buscador no tenía un plazo máximo y una solicitud sin respuesta podía dejar «Buscando…» indefinidamente. Ahora se cancela después de 20 segundos, informa del problema y ofrece **Reintentar búsqueda**. Las respuestas vencidas o de una consulta anterior se descartan. Los resultados asociados a una versión anterior de los datos dejan de ser seleccionables mientras se renuevan.

Las flechas permiten pasar al resultado y recorrer la lista, Enter abre la ficha y Escape cierra la lista devolviendo el foco sin reabrirla ni borrar el texto.

### Información y resultados visibles

Las fichas incorporan uso, material, acceso, capacidad, techo y atributos registrados de extintores. Los valores booleanos desconocidos se mantienen distintos de «No». Si cambia la ruta de una foto que había fallado, se vuelve a intentar la nueva imagen.

La consulta de capas podía encontrar oficinas que permanecían ocultas por otros filtros, incluso después de activar la capa. Ahora explica cuántas coincidencias están ocultas y ofrece **Mostrar todas las coincidencias**. La acción activa sus capas y categorías y limpia los filtros de oficinas que las ocultaban, conservando las condiciones de la consulta. **Encuadrar resultados** aplica la misma restauración de visibilidad antes de ajustar el mapa.

## Verificación

- Pruebas unitarias de la definición común de oficina, incluyendo catálogo sin enriquecer, otro tipo, otro grupo y falta de carrera.
- Chromium con Auth/HTTP controlados: aula vinculada, cancelación de salida y recarga del navegador, descarte confirmado, guardado pendiente, rechazo de escritura, borradores de datos/fotos, búsqueda vencida y reintento.
- Visor: teclado, datos de las fichas, cero y desconocidos, restauración de coincidencias, filtros y cruces, rutas, GPS controlado, móvil y errores de carga.
- El sitio HTTPS publicado se verifica con lectura anónima real, CSP, descarga GeoJSON, instalación y funcionamiento sin conexión.

Los casos positivos de oficinas y fotos usan fixtures o las pruebas aisladas existentes. No se insertan datos ficticios en MapDir ni se repiten migraciones o seed. El reporte final está en `verificacion-fiabilidad.json`.

Publicada y verificada el 30/11/2026 en https://sig-uagrm-grupo10.pages.dev/, despliegue https://57f41d4c.sig-uagrm-grupo10.pages.dev/. Pasaron 80 pruebas unitarias, 19 recorridos públicos, 11 de administración/sincronización y dos sobre el sitio HTTPS real. Después del bloqueo final de formularios y mapa se repitieron correctamente los siete recorridos de edición, registro y fiabilidad afectados. Build, TypeScript y lint correctos; auditoría con cero vulnerabilidades; los 40 originales conservan sus SHA-256.
