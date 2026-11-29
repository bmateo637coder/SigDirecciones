# Fase 5 — Apuntar, administración y PWA

Esta entrega incorpora el punto 21, la edición con sesión y el uso de capas públicas sin conexión. Se mantienen las seis migraciones existentes: no se añadieron tablas, columnas ni funciones SQL. Los originales de `docs/` y `datos/` se conservan.

## Funciones incorporadas

- **Apuntar:** GPS continuo solicitado por botón, alta precisión, rumbo absoluto, permiso explícito de orientación cuando el navegador lo requiere, cono de 30° y radio de 80 m. Consulta `cercanos_en_direccion()` con Supabase; en la copia local usa geodesia WGS84. Sin brújula válida muestra cercanía, sin suponer norte. Presenta distancia, flecha relativa y ficha destacada con datos disponibles. Advierte sobre precisión mayor a 25 m.
- **Ciclo de sensores:** detiene GPS y listeners al salir del modo, ocultar la página o pulsar detener. Descarta respuestas canceladas; una orientación sin actualizar durante 10 segundos vuelve a cercanía y un GPS sin actualizar durante 30 segundos deja de mostrarse como vigente. No se almacena la ubicación del visitante.
- **Administración:** ingreso por email y contraseña mediante Supabase Auth, sin registro. Sesión solo en memoria y renovable; el cliente de lectura anónima está separado del cliente de edición. Edición de atributos de unidad y ambiente del Grupo 10, con control de concurrencia por `actualizado_en` y RLS. No hay credenciales incorporadas.
- **Ambientes:** permite marcar verificado hoy y mover el punto real arrastrándolo o pulsando el mapa. La sede la deriva el trigger. El servidor conserva la regla de 10 m y el formulario muestra su mensaje de rechazo; el marcador vuelve a la ubicación anterior. Los cambios solo se envían al pulsar guardar.
- **Fotos:** carga JPEG, PNG o WebP, hasta 10 MB; dueño físico del Grupo 10, tipo, descripción y opción principal. Lee la sigla del grupo en la base y genera `<GRUPO>/<CODIGO>/<UUID>.<ext>`. Si falla la ficha de foto, intenta retirar el archivo recién subido y reporta si no logra limpiarlo. El índice de la base rechaza una segunda principal. Para fotos adicionales se debe dejar esa opción desmarcada.
- **Calidad:** consulta las tres vistas existentes de ambientes fuera del edificio, vías desconectadas y entradas sin vía. Presenta el total exacto y hasta 100 códigos por vista.
- **PWA:** manifiesto, íconos PNG de 192 y 512 px, instalación cuando el navegador la ofrece y aviso de actualización. Precarga recursos propios, capas y directorio públicos. Una actualización pide acción del usuario para evitar recargar un formulario sin aviso.

## Modelo y datos pendientes

`unidad` no admite `geom`, `verificado_en` ni fotos propias en el modelo. Su oficina se edita como `ambiente`; las fotos pertenecen al ambiente, edificio, área o punto de interés. La interfaz respeta esta diferencia, sin agregar columnas para cumplir una frase general del prompt.

La copia entregada sigue teniendo **cero ambientes reales**, 98 carreras y una entrada. El administrador no crea oficinas por clic ni convierte referencias textuales en coordenadas. Cuando se disponga del levantamiento real, se incorpora mediante el ETL de Fase 2 y aparece en los selectores y en el modo de apuntar. Los puntos usados para las pruebas permanecen exclusivamente en fixtures y transacciones revertidas, fuera de `public/`.

Las políticas adoptadas permiten a los usuarios habilitados en Auth escribir datos del Grupo 10. El proyecto todavía no define una autorización por usuario o una lista adicional de administradores. Por eso es necesario mantener cerrado el registro público y crear únicamente las cuentas autorizadas.

## Alcance sin conexión

La PWA debe abrirse una vez con conexión y completar la instalación del service worker. Después permite abrir mapa, fichas, directorio, búsqueda y cálculo local de rutas con la copia pública precargada. Los mosaicos de OpenStreetMap requieren conexión y no se descargan masivamente ni se guardan con el service worker.

Después de una lectura remota correcta se guarda una copia pública separada por URL de proyecto Supabase. No incluye JWT, contraseñas, respuestas Auth ni GPS. Si falla la conexión, se ofrece **Abrir copia pública de lectura**: el usuario elige expresamente ese modo y ve la fecha. Si todavía no hay copia de su proyecto se usa el snapshot público del ETL, claramente rotulado. No se sustituye una búsqueda o RPC remota fallida por un resultado local sin esa elección.

En esa copia la administración es de lectura y las consultas geográficas se resuelven localmente. No se encolan escrituras ni fotos para sincronizar después. La caché puede ser eliminada por el navegador o no caber en el almacenamiento; no se promete disponibilidad permanente. Las fotos remotas tampoco se precargan.

## Archivos principales

`web/src/apuntar.ts`, `PanelApuntar.tsx`, `administracion.ts`, `PaginaAdmin.tsx`, `EditorPunto.tsx` y `Pwa.tsx`; integración en `App.tsx`, `Mapa.tsx`, `datos.ts`, estilos y configuración Vite. Íconos en `web/public/`. Pruebas en `web/tests/`, configuraciones Playwright separadas para visor, administración y producción PWA. El script `scripts/probar_fase5.py` contrasta dirección, edición y RLS con PostGIS real.

## Abrir y comprobar

Desde `sig-uagrm-grupo10`:

```powershell
cd web
npm ci
npm run dev
```

Abrir `http://127.0.0.1:5173`. Probar **Apuntar → Activar GPS y brújula**. En una computadora sin brújula se verá la alternativa de cercanía. Fuera de las sedes puede no haber lugares cercanos; eso no desplaza el mapa ni crea oficinas.

Para probar la PWA, detener Vite de desarrollo y ejecutar:

```powershell
npm run build
npm run preview
```

Abrir `http://127.0.0.1:4173`, esperar el aviso de copia lista y recargar. Cortar la conexión desde las herramientas de red del navegador y volver a abrir el directorio o cambiar de sede. La instalación depende del soporte del navegador; en Safari se usa Compartir → Añadir a pantalla de inicio. GPS y orientación en un teléfono requieren HTTPS o un origen localhost seguro, no la IP HTTP de esta computadora.

Comprobaciones desde `web/`, una después de otra:

```powershell
npm run build
npm run lint
npm run typecheck
npm run test
npm run test:admin
npm run test:pwa
npm run test:e2e
npm audit
```

`test:pwa` necesita el build previo. Las suites usan servidores propios y carpetas de resultados distintas. Ejecutarlas en serie evita el bloqueo de procesos Vite sobre un mismo checkout. Las capturas quedan en `salidas/web/`; los reportes del navegador en `web/test-results/`.

Desde la raíz, para regenerar los seis casos SQL y comprobar la edición:

```powershell
python scripts/probar_fase5.py
python scripts/inspeccionar.py
```

La base PostgreSQL es temporal y se elimina al terminar; no se lee `DATABASE_URL` ni se modifica una cuenta externa. El script conserva sus resultados en `plan/verificacion-sql-fase-5.json` y `web/tests/fixtures/apuntar-postgis.json`.

## Configuración manual de Supabase

Para revisar el mapa, el directorio y los sensores locales no se necesita ninguna cuenta. La administración de producción requiere una cuenta propia, sin compartir contraseñas aquí:

1. Seguir `supabase/README.md` para preparar las seis migraciones, seed y Storage; cargar los datos con el ETL. Si ya está hecho, no repetir la carga sin revisar su simulación.
2. En Supabase, abrir **Authentication → Sign In / Providers** y comprobar que el registro de nuevos usuarios esté desactivado, como exige la guía de seguridad del proyecto.
3. En **Authentication → Users**, crear únicamente la cuenta de quien administrará el Grupo 10. Conservar su contraseña de forma privada. La aplicación no incluye alta pública ni recuperación de contraseña.
4. Completar en `.env` de la raíz las variables públicas `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`, y reiniciar Vite. Nunca usar `service_role`, `sb_secret_` o la contraseña de PostgreSQL en variables `VITE_`.
5. Abrir **Administrar**, ingresar con esa cuenta y elegir una unidad propia. Después del levantamiento, los ambientes reales estarán disponibles para edición y verificación.

En Cloudflare no hay pasos en esta fase: publicación y pruebas finales sobre HTTPS corresponden a Fase 6.

## Resultados de esta entrega

Build, lint y TypeScript sin errores. Pasaron 46 pruebas de datos, nueve recorridos del visor, uno de administración y uno de PWA sin conexión. PostGIS validó seis casos de dirección y once comprobaciones de edición/RLS/Storage. Los 40 originales conservan sus SHA-256; npm audit reportó cero vulnerabilidades. Las dependencias transitivas glob y minimatch de Workbox se fijan a versiones corregidas mediante overrides, verificadas en el build y la prueba offline.

Evidencia: [verificacion-fase-5.json](verificacion-fase-5.json) y [verificacion-sql-fase-5.json](verificacion-sql-fase-5.json).

Fase 5 completa. Se detiene antes de publicar conforme a `AGENTS.md` y al prompt adoptado: «Trabaja por fases y detente al final de cada una». La siguiente fase requiere la revisión del usuario. No se hizo push ni despliegue.

## Límites de la comprobación

Auth y Storage HTTP se prueban con respuestas controladas; reglas, geodesia y RLS se comprueban en PostgreSQL/PostGIS real. No se verificó una cuenta Supabase externa ni el magnetómetro de un teléfono físico. La prueba en campo de brújula, precisión GPS e instalación en el teléfono del grupo sigue siendo necesaria antes de presentar el trabajo.

Referencias técnicas: [permisos de orientación](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static), [orientación de WebKit](https://developer.apple.com/documentation/webkitjs/deviceorientationevent), [Supabase Auth](https://supabase.com/docs/reference/javascript/auth-signinwithpassword), [registro del service worker](https://vite-pwa-org.netlify.app/guide/register-service-worker).
