# Revisión de errores — 28 de noviembre de 2026

Se revisaron carga de datos, caché, búsqueda, rutas, sensores, administración y publicación. Los 48 casos de datos existentes y el lint pasaron al comenzar. Se añadieron escenarios de fallo; antes de corregir, fallaron la prueba de caché bloqueada y los dos recorridos de carga lenta/reinicio de GPS. No se modificaron `docs/`, `datos/`, el esquema SQL ni las coordenadas.

## Correcciones

| Problema | Consecuencia anterior | Corrección |
| --- | --- | --- |
| Cache Storage no disponible | Abrir la copia de lectura terminaba con `SecurityError`, aunque el snapshot incluido podía leerse. | Una caché bloqueada o dañada permite pasar a la copia pública incluida. Se mantiene la elección explícita del usuario. |
| Carga que no termina | La pantalla podía permanecer cargando indefinidamente. | Límite de 20 segundos, cancelación de la petición, mensaje y reintento. Una respuesta posterior al límite no reemplaza el estado elegido. Con Supabase se ofrece además abrir la copia de lectura. |
| Estado residual del GPS | Un error o la fecha de la sesión anterior podía reaparecer al reiniciar. Una lectura inválida podía dejar el marcador anterior. | Detener reinicia fecha, error y resultados; GPS inválido o vencido retira la posición. Se validan rango y precisión. Cancelar mientras se pide brújula impide iniciar GPS después. |
| Consulta direccional cancelada o fallida | Podía quedar «Consultando…» al detener, mostrarse una lista de un rumbo anterior o confundir un error de red con ausencia de lugares. | Los resultados, carga y error pertenecen a las coordenadas y rumbo consultados. Se descartan respuestas canceladas, no se conservan resultados de otra consulta y un fallo no se presenta como inventario vacío. |

Los cambios están en `web/src/datos.ts`, `App.tsx` y `PanelApuntar.tsx`. Las regresiones nuevas se comprueban en `web/tests/datos.test.ts`, `web/tests/e2e/errores.spec.ts` y `web/tests/admin/sensores.spec.ts`.

La caché bloqueada es un caso contemplado por la [documentación de CacheStorage](https://developer.mozilla.org/en-US/docs/Web/API/CacheStorage). La cancelación de lecturas pendientes usa [AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController/abort).

## Comprobaciones

Pasaron 50 pruebas de datos, lint y build con TypeScript; 12 recorridos del visor, dos de administración simulada y dos de Pages local. También pasaron los dos recorridos sobre HTTPS público después de publicar. npm audit reportó cero vulnerabilidades y se verificaron las huellas de los 40 originales.

La actualización está en https://sig-uagrm-grupo10.pages.dev/ y el despliegue inmutable es https://6cb4eedc.sig-uagrm-grupo10.pages.dev/. El código corregido está en el commit `ad98f75`.

Desde `web/`, ejecutar las suites en serie:

```powershell
npm run build
npm run lint
npm run test
npm run test:admin
npm run test:e2e
npm run test:pages
npm audit
```

El build incluye TypeScript. Las pruebas incluyen respuestas HTTP controladas y relojes/GPS simulados para reproducir vencimientos sin esperar medio minuto. Los recorridos usan datos públicos reales; las respuestas de error de prueba no se cargan en producción ni crean oficinas.

Desde la raíz, `python scripts/inspeccionar.py` verifica las huellas de los 40 originales. `python scripts/preparar_publicacion.py` valida el build antes de subirlo a la aplicación existente, sin crear otro proyecto.

La evidencia y el estado de publicación de esta revisión se guardan en `verificacion-revision-2026-11-28.json`.

## Pendientes externos

El usuario confirmó que todavía no creó el proyecto Supabase; esta revisión no presenta las respuestas HTTP controladas como una comprobación de Auth/Storage reales. La verificación física de GPS y magnetómetro y el levantamiento de oficinas siguen pendientes. No se sustituyen esos datos con puntos ficticios.
