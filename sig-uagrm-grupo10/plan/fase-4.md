# Fase 4 — Directorio y rutas

Entrega: 27 de noviembre de 2026. Autorizada por el usuario al solicitar continuar después de revisar la entrega de Fase 3.

## Resultado

La web incorpora navegación entre Mapa, Directorio y Rutas. El directorio muestra las 98 carreras de las 18 facultades, con responsable, cargo, correo y referencia documental de ubicación. Se filtra por facultad, carrera o responsable, sin distinguir tildes.

Las 98 referencias del CSV se mantienen como texto, incluidas sus 15 marcas de pendiente. Las provincias conservan su localidad. Los tres responsables ausentes se muestran como no registrados. Un módulo escrito en el documento no se convierte en un edificio por proximidad o semejanza de nombre.

«Ver en el mapa» solo se ofrece para ambientes Point vinculados a la carrera, con una sede disponible. La fuente actual no tiene oficinas levantadas, por lo que ese botón no aparece en las 98 carreras. El flujo está preparado para mostrar uno o varios ambientes reales por carrera cuando se carguen.

El planificador admite origen y destino por buscador, clic en el mapa o GPS. La ficha de un lugar con geometría tiene «Cómo llegar». Las carreras sin coordenadas no pueden convertirse en destinos. En polígonos, el extremo de ruta es una referencia del borde de su geometría, rotulada como acceso sin verificar, y nunca una oficina o una puerta inventada.

## Cálculo y límites cartográficos

Con Supabase se utiliza la RPC ruta() existente. En la copia local se ejecuta Dijkstra sobre las mismas 690 vías aceptadas, conservando sus vértices y calculando distancias WGS84 con GeographicLib. El modo local se identifica en la interfaz. El cálculo no utiliza una ruta comercial de terceros ni una recta como sustituto de una red desconectada.

Ambos modos conectan cada extremo al nodo más cercano de la red completa, como máximo a 100 m. La red se dibuja con línea sólida y las conexiones aproximadas con línea discontinua. Se muestran distancia, tiempo estimado a 1,2 m/s y los servicios de seguridad/salud cercanos, con íconos y colores del catálogo.

La fuente contiene 684 vías con accesible desconocido, 6 no accesibles y **0 confirmadas accesibles**. «Solo accesible» excluye tanto falso como desconocido; no busca un nodo alternativo para fingir un acceso confirmado. Actualmente devuelve un impedimento claro. Se probó la rama positiva con un tramo confirmado únicamente en una transacción de prueba revertida.

Las 15 vías rechazadas en Fase 2 siguen fuera de la copia. Las sedes separadas o los componentes desconectados producen un mensaje sin dibujar un recorrido inventado. El inventario real de puntos sigue siendo una entrada, sin extintores ni centros médicos relevados. El mensaje de ausencia no afirma que esos servicios no existan.

El GPS solo se solicita mediante un botón, con lectura nueva, alta precisión y tiempo máximo de espera. Se muestra su precisión y se advierte cuando supera 25 m. Un permiso denegado permite seguir eligiendo el punto en mapa o buscador. No se conserva una posición anterior como si fuera una nueva lectura exitosa. No hay seguimiento continuo ni brújula en esta fase.

Editar extremos, accesibilidad o radio cancela respuestas pendientes y retira la línea anterior. Cambiar la sede mediante su selector limpia el recorrido. Los puntos de seguridad calculados pueden abrir su ficha con los datos cargados del lugar.

## Implementación

- `web/src/PaginaDirectorio.tsx` y `directorio.ts`: filtros, relaciones carrera/facultad, referencias y ambientes vinculados.
- `web/src/PanelRutas.tsx`, `useRutas.ts` y `rutas.ts`: formulario, GPS, cancelación, grafo local y distancias geodésicas.
- `web/src/Buscador.tsx`: buscador reutilizable para mapa, origen y destino, con debounce y cancelación.
- Cambios en App, Mapa, Ficha y datos: navegación, líneas, extremos, seguridad cercana, «Cómo llegar» y RPC de ruta.
- `scripts/exportar_directorio.py` y `web/public/datos/ubicaciones.json`: copia textual del CSV, sin modificar los originales ni el esquema. El exportador general también actualiza esta copia.
- `scripts/probar_rutas_web.py`, fixtures y pruebas: resultados reales de ruta() generados en una base aislada y comparados con el cliente local.

No se agregaron columnas, tablas ni migraciones SQL. No se modificaron docs/ ni datos/. No se reutilizó el proyecto anterior.

## Cómo revisar

Desde la carpeta exterior «proyecto SIG»:

```powershell
cd sig-uagrm-grupo10/web
npm ci
npm run dev
```

Abrir la dirección que imprime Vite. En Directorio, filtrar FICCT y buscar sistemas; después probar FAICHI para ver San Ignacio de Velasco. En Rutas, elegir dos puntos de Ciudad Universitaria. También se puede buscar CU-E001, abrir su ficha y pulsar Cómo llegar. Los extremos se pueden intercambiar.

El modo normal permite recorrer los componentes conectados; el modo accesible informa que no hay confirmación suficiente. Si se usa GPS desde otra ciudad o muy lejos de las vías, se muestra que no hay red a menos de 100 m. El GPS funciona en localhost o HTTPS, con permiso explícito del navegador.

No se requiere hacer nada a mano en Supabase o Cloudflare para esta revisión local. La cuenta real sigue sin conectar; las instrucciones para configurarla están en [web/README.md](../web/README.md). No se publicó, ni se hizo push.

## Verificación

Build, lint y TypeScript pasan. Hay 31 pruebas de datos, incluidas las de directorio, contrato de RPC, cancelación y 14 escenarios contrastados con PostgreSQL/PostGIS/pgRouting. La comparación contempla ida y vuelta, curvas, mismo nodo, conexiones aproximadas, accesibilidad, sedes desconectadas, coordenadas fuera de red, radio cero y servicios de emergencia/salud.

Los extintores, botiquines y consultorio de los casos positivos existen solo en fixtures y transacciones de prueba revertidas. No entran en web/public/ ni en la web real. Se verifica una tolerancia de 0,2 m en distancia y 0,2 s en tiempo por redondeo y exportación, y se comparan servicios, mensajes y vértices curvos.

Siete recorridos Chromium comprueban escritorio, celular, directorio, búsqueda, selección de puntos, precisión GPS controlada, permiso denegado, rutas, accesibilidad y las funciones anteriores del mapa. Las capturas quedan en salidas/web/fase4-*.png. Las pruebas GPS usan posiciones controladas del navegador; todavía no se probó un teléfono físico. La RPC HTTP se comprueba con respuestas controladas y el SQL con una base local real, sin afirmar una conexión Supabase externa.

Comandos en web/: `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:e2e`. Desde la raíz, `python scripts/probar_rutas_web.py` regenera los 14 resultados SQL y `python scripts/inspeccionar.py` verifica las huellas originales. Ver [la evidencia](verificacion-fase-4.json).

La siguiente etapa es Fase 5: apuntar con el celular, administración y PWA. Se cierra esta fase para revisión conforme al prompt adoptado y AGENTS.md.
