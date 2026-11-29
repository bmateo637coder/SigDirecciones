# Fase 3 — Mapa, capas, leyenda, ficha y búsqueda

Entrega: 27 de noviembre de 2026. Autorizada por el usuario al solicitar continuar después de la entrega de Fase 2.

## Resultado

La aplicación web ya abre localmente y permite explorar las tres sedes con sus geometrías reales. Inicia en CU; la navegación se limita al entorno del polígono de la sede seleccionada. No utiliza las coordenadas ni la restricción rectangular del proyecto anterior.

Se implementaron React, Vite, TypeScript, react-leaflet, Tailwind y el cliente Supabase. El mapa incluye sedes, edificios, áreas, vías, ambientes por categoría y puntos de interés. Los grupos no se filtran por autor: cualquier dato válido de las capas del modelo puede aparecer.

La ficha se abre mediante mapa, teclado o buscador; muestra los campos disponibles, servicios, enlaces, fotos reales de Storage cuando existen y estado de verificación. Las carreras sin ambiente se muestran como unidades sin coordenada. Cerrar una ficha devuelve el foco al buscador o al control móvil. No se ofrecen rutas ficticias: su cálculo corresponde a Fase 4.

## Datos y conexión

Sin variables públicas configuradas funciona con una copia local generada desde el ETL y SQL: 926 geometrías y 116 unidades, entre ellas las 98 carreras. Los colores e íconos temáticos vienen de v_leyenda; las tablas tipo_* solo permiten resolver códigos a partir de IDs. Sedes y edificios carecen de simbología de catálogo en el modelo y usan un estilo estructural neutro, documentado sin agregar columnas.

La interfaz identifica la copia local y mantiene fuera las 15 vías rechazadas, las 17 referencias sin código y los tres ejemplos sintéticos. Las oficinas reales siguen sin coordenadas; un resultado sin ubicación abre su información sin desplazar el mapa a una localidad supuesta.

Con las dos variables públicas de Supabase, se leen tablas/vistas mediante solicitudes paginadas y se busca con la RPC buscar(texto), debounce y cancelación. No se cambian los datos remotos por locales cuando hay un error. No se usó una cuenta real de Supabase: se verificaron el contrato HTTP con respuestas controladas y el cast geométrico en PostgreSQL. La carga local sí recorre migraciones → ETL → PostGIS → GeoJSON → navegador.

No hay secretos en la copia o el frontend. El arranque y la compilación rechazan claves secretas/service_role en la variable de clave pública. No se modificó el modelo SQL ni los originales.

## Archivos principales

- `web/src/App.tsx`: estructura adaptable, búsqueda, filtros y estado de selección.
- `web/src/Mapa.tsx`: Leaflet, geometrías, encuadre por sede, selección y avisos del mapa base.
- `web/src/Ficha.tsx`: atributos, enlaces seguros, servicios, fotos y navegación por teclado.
- `web/src/Icono.tsx`: correspondencia de íconos del catálogo, con marca genérica para otros íconos.
- `web/src/modelo.ts` y `datos.ts`: tipos, relaciones, lectura local/Supabase y búsqueda.
- `web/src/styles.css`: interfaz en español con controles táctiles y adaptación móvil.
- `web/public/datos/campus.json`: copia de datos aceptados; `scripts/exportar_web.py` la regenera en una base aislada.
- Configuración Vite/TypeScript/ESLint, dependencias bloqueadas, pruebas de datos y recorridos Playwright.

## Cómo revisar

Desde la raíz del repositorio:

```powershell
cd web
npm ci
npm run dev
```

Abrir la dirección impresa por Vite, normalmente http://127.0.0.1:5173. En celular o ventana estrecha, usar «Explorar mapa». Buscar CU-E001 y FAICHI-ZOO permite contrastar un edificio ubicado con una carrera cuya oficina está pendiente.

No se necesita hacer ningún paso en Supabase o Cloudflare para esta revisión local. Para conectar una cuenta propia, ver [web/README.md](../web/README.md); las claves privadas permanecen fuera de Vite. La publicación corresponde a Fase 6.

## Verificación y límites

Build, lint y TypeScript pasan. Diez pruebas de datos y tres recorridos Chromium comprueban búsqueda, selección, filtros, sedes, ficha, celular sin desbordamiento, teclado y recuperación ante un fallo de carga. La conexión HTTP de Supabase se comprueba con respuestas simuladas, no con una cuenta real. Ver [la evidencia](verificacion-fase-3.json).

Las capturas de escritorio y celular se generan en salidas/web/. El proveedor externo de imágenes OSM puede tardar o fallar; el visor lo informa y conserva sus capas. La atribución se mantiene visible. No se certifican ubicaciones de oficinas, conectividad completa de vías ni accesibilidad: continúan los pendientes cartográficos documentados en Fase 2.

Se conservaron las huellas de los 40 insumos. No se hizo push ni publicación. La fase termina para revisión según AGENTS.md y el prompt adoptado; la próxima etapa es Fase 4: directorio de carreras y rutas.
