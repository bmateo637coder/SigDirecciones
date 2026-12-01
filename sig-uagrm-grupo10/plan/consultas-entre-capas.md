# Consulta pública entre capas — 0.6.0

El visitante puede consultar atributos de las seis capas, combinar condiciones y usar información de otra capa sin iniciar sesión. En celular debe abrir **Explorar mapa**; en escritorio el panel está abierto junto al mapa. Todo se limita a la sede elegida.

## Uso

1. En **Consulta de capas**, elegir **Capa de resultados**. La búsqueda de texto y los campos disponibles corresponden a esa capa.
2. Pulsar **Añadir condición**, elegir campo, comparación y valor. Se admiten hasta seis condiciones. Con dos o más se puede elegir **Cumplir todas (Y)** o **Cumplir al menos una (O)**. La búsqueda de texto se exige además del grupo de condiciones.
3. Para combinar información, activar **Cruzar con otra capa**. Elegir la capa de referencia y una relación: distancia máxima, intersección o vínculo de edificio. La referencia admite su propia búsqueda y hasta seis condiciones Y/O. Todas esas condiciones deben cumplirse en un mismo elemento de referencia; cada resultado debe relacionarse con al menos uno de ellos.
4. Las coincidencias se resaltan en azul. Las capas no consultadas sirven de contexto. **Mostrar solo resultados y límite de sede** las oculta. Los interruptores de capas, las categorías y los filtros de oficinas siguen funcionando; el aviso sobre el mapa muestra cuántas coincidencias están realmente dibujadas.
5. **Encuadrar resultados** ajusta el mapa al conjunto. **Ver lista de resultados** abre fichas sin borrar la consulta. **GeoJSON** descarga las geometrías y los atributos de todas las coincidencias, junto con sede, resumen y fecha de los datos consultados. No se limita a la página visible de la lista.
6. **Limpiar consulta de capas** restablece la consulta general. Los filtros específicos de oficinas tienen su propio botón de limpieza.

Los tres ejemplos permiten empezar con edificios de dos o más pisos, vías con techo o vías situadas a un máximo de 100 m de una entrada.

## Ejemplos de combinación

- Oficinas y ambientes → facultad igual a FICCT → cruzar con Edificios → mismo edificio → tiene ascensor igual a Sí. Requiere que el ambiente tenga `edificio_id` registrado y que ese edificio tenga ascensor confirmado.
- Vías → tiene techo igual a Sí → cruzar con Puntos de interés → distancia máxima 100 m → tipo Entrada.
- Áreas y espacios → acceso Público → cruzar con Edificios → intersecta o está dentro de → número de pisos mayor o igual a 2.
- Edificios → número de pisos mayor o igual a 2 y menor o igual a 5. Cambiar Y por O modifica explícitamente la lógica del grupo.

Los ejemplos pueden devolver cero: se consultan únicamente los atributos registrados. No se deduce que haya ascensor, accesibilidad, oficina o edificio vinculado porque el lugar esté cerca de otro.

## Semántica y límites

- «Sin dato» distingue valores nulos de falso y de cero. «Diferente de Sí» no incluye datos desconocidos. Para buscarlos se usa el operador **sin dato**.
- Se ofrecen campos apropiados para cada capa, con números, fechas, Sí/No, catálogos y texto sin distinción de tildes o mayúsculas. Las condiciones incompletas muestran un aviso y no devuelven resultados parciales engañosos.
- La distancia de 0 a 1000 m es geográfica y aproximada, sobre las geometrías completas; no representa un recorrido peatonal. La intersección incluye contención y respeta huecos de polígonos. Las comprobaciones emplean Turf: [intersección](https://turfjs.org/docs/api/booleanIntersects) y [distancia a líneas](https://turfjs.org/docs/api/pointToLineDistance), con unidades de metros. Se comparan bordes y puntos en ambas direcciones, con criba previa de cajas y caché por geometría.
- **Mismo edificio** usa identificadores reales: edificio → id; ambiente/punto → edificio_id. No compara nombres ni confunde IDs de tablas diferentes. Un elemento no se relaciona consigo mismo cuando se consulta su misma capa.
- Las referencias se obtienen de toda la capa en la sede seleccionada, aunque esa capa esté oculta. No dependen de los filtros de presentación, para evitar cruces circulares.
- La facultad se obtiene recorriendo las relaciones de las unidades, con protección ante ciclos. Las carreras sin GPS siguen en el Directorio; no se fabrican geometrías para incluirlas en una consulta espacial.
- Las capas públicas de MapDir se siguen consultando cada 30 s, al recuperar foco/conexión y mediante **Actualizar datos**. Las consultas se recalculan con los datos nuevos conservando sus condiciones. El encuadre solo cambia por una acción explícita o por cambios reales en un lugar seleccionado.
- La exportación es de lectura pública. No exporta credenciales, sesiones ni ubicación del visitante. No modifica la base ni requiere migraciones o seed.
- La compilación separa el núcleo de React en un recurso cacheable mediante [codeSplitting de Rolldown](https://rolldown.rs/reference/OutputOptions.codeSplitting), para mantener el módulo principal por debajo del umbral de tamaño del compilador. La PWA incluye ambos recursos.

## Verificación

`tests/consultas.test.ts` comprueba la lógica de atributos, nulos, fechas, Y/O, relaciones por identificador, aislamiento por sede, geometrías completas, actualizaciones y catálogos vacíos.

`tests/e2e/consultas.spec.ts` recorre la consulta pública, cruces espaciales, cruce por edificio con fixtures, exportación, ficha, límites y celular. `tests/admin/sincronizacion.spec.ts` comprueba además altas, movimientos y bajas que modifican una consulta entre capas sin perder sus filtros.

Los fixtures se interceptan en el navegador o se construyen en memoria. No se añaden oficinas ficticias a MapDir. Los resultados finales de las pruebas y la publicación se registran en `verificacion-consultas-capas.json`.

Publicada y verificada el 30/11/2026 en https://sig-uagrm-grupo10.pages.dev/, despliegue https://961903c0.sig-uagrm-grupo10.pages.dev/. La consulta anónima de esta revisión devolvió cero ambientes; los edificios, áreas, vías y la entrada están disponibles. No se añadieron puntos para rellenar el mapa. Pasaron 79 pruebas unitarias, los 17 recorridos públicos (incluida la repetición de los corregidos), seis de administración/sincronización controlada y dos sobre el sitio HTTPS real. Build, lint, TypeScript, auditoría de dependencias y huellas de 40 originales correctos.
