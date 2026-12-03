# Fase 6 — Sitio publicado y verificado

Sitio publicado el 27 de noviembre de 2026 en **https://sig-uagrm-grupo10.pages.dev/**. Despliegue verificado: https://fc8c1212.sig-uagrm-grupo10.pages.dev/. El usuario creó su cuenta Cloudflare y autorizó Wrangler; se creó un proyecto Pages nuevo y se subió el paquete validado. No se hizo push ni se modificó la versión anterior.

Pasaron las dos pruebas sobre la URL HTTPS pública: cabeceras y CSP, mapa, búsqueda, fichas, directorio, instalación según Chromium, sensores controlados y funcionamiento sin conexión. **Supabase sigue sin crear/conectar** y la verificación con un teléfono físico sigue pendiente. La versión publicada usa la copia pública de lectura.

## Preparación realizada

- Wrangler instalado y fijado mediante `package-lock.json`.
- `web/wrangler.jsonc` define un proyecto nuevo `sig-uagrm-grupo10`, salida `web/dist` y fecha de compatibilidad. No contiene cuenta, tokens ni bindings de pago.
- La compilación genera `_headers` con política de seguridad, sensores propios habilitados, protección frente a contenido interpretado como otro tipo y recarga del service worker. El origen de Supabase se obtiene de la URL pública al compilar, incluido un dominio propio. No se permiten scripts de terceros ni `unsafe-eval`.
- El build rechaza variables públicas incompletas, claves privadas y una URL de Supabase sin HTTPS o con credenciales incrustadas. El servidor de desarrollo sigue disponible sin variables.
- El empaquetador incluye únicamente el sitio compilado, comprueba las 98 carreras, excluye puntos sintéticos y rechaza archivos inesperados o credenciales privadas. Genera un ZIP para el panel de Cloudflare y un manifiesto SHA-256 fuera del ZIP.
- Se verificaron cabeceras, búsqueda, fichas, directorio, instalación y sensores en el servidor local de Pages, incluido uso sin conexión. La comprobación de instalación de Chromium no devolvió errores.

La aplicación de localhost permanece en `http://127.0.0.1:5173/`. Los servidores creados por las pruebas de Pages se detienen al finalizar y no sustituyen ese enlace.

## Paquete listo

Desde la raíz del proyecto:

```powershell
cd web
npm ci
npm run release
```

Produce:

```text
salidas/publicacion/sig-uagrm-grupo10.zip
salidas/publicacion/manifiesto.json
```

Los archivos están ignorados por Git. El ZIP tiene `index.html` en su raíz, sin una carpeta `dist` que lo envuelva. No contiene originales Word/Excel/SHP, archivos `.env`, dependencias, pruebas ni código SQL. No se sube automáticamente al generar el paquete.

Sin variables de Supabase, esta entrega publica la **copia pública de lectura** del ETL: mapa, búsqueda, directorio, rutas locales y modo de apuntar. La administración explica que necesita Supabase. No hay cuentas o contraseñas de demostración ni ubicaciones inventadas.

## Acceso Cloudflare configurado

La cuenta ya fue creada y autorizada. Wrangler conserva la sesión en la configuración del usuario, fuera del repositorio. No se copiaron tokens ni contraseñas al proyecto. Para recuperar la sesión en otra computadora o si vence, usar el acceso con permisos de cuenta y Pages:

Desde `web/`, solo si se necesita iniciar sesión nuevamente:

```powershell
npx wrangler login --scopes account:read user:read pages:write
```

El navegador solicitará autorizar Wrangler. La sesión se guarda en la configuración del usuario, fuera del repositorio. Después comprobar:

```powershell
npx wrangler whoami
```

Si hay varias cuentas, identificar la que pertenece al proyecto antes de crear recursos; no seleccionar una organización por suposición.

## Publicar con carga directa

Se prepara carga directa porque este repositorio todavía no tiene un remoto GitHub configurado. No hace falta hacer push. Cloudflare no permite convertir después un proyecto de carga directa en uno con integración Git: para eso se crea otro proyecto. La [guía oficial de carga directa](https://developers.cloudflare.com/pages/get-started/direct-upload/) explica la diferencia.

El proyecto ya existe: para actualizarlo basta `npm run deploy`. Si se recrea en otra cuenta, el comando de creación se usa solo una vez y solo tras comprobar que no existe. `--force` en la creación impide que Wrangler desvíe un proyecto estático nuevo hacia Workers; no borra proyectos ni se necesita en actualizaciones:

```powershell
npx wrangler pages project create sig-uagrm-grupo10 --production-branch master --force
npm run deploy
```

El primer comando se ejecuta una sola vez. Si el proyecto ya existe, comprobar su configuración antes de usarlo; no sobrescribir un sitio ajeno ni la versión anterior `uagrm-mapa`. `deploy` vuelve a compilar y validar el paquete antes de subir `dist`. El comando devuelve la URL efectiva; no se supone que un nombre `.pages.dev` esté disponible antes de crear el proyecto.

Como alternativa, en el panel de Cloudflare abrir **Workers & Pages → Create application → Pages → Upload assets** (la interfaz puede cambiar), crear el proyecto de carga directa y subir `sig-uagrm-grupo10.zip`. El panel admite ZIP; Wrangler usa la carpeta compilada, no el ZIP. Conservar `_headers` al subir.

Para integración Git futura, el proyecto Vite se construye desde `web/`, con `npm run build`, directorio de salida `dist` y Node 24. Las variables VITE se incorporan al build; cambiarlas requiere volver a compilar. Nunca colocar `DATABASE_URL`, `service_role` ni claves secretas en las variables del frontend.

## Conectar Supabase después de crear su proyecto

No se creó una base remota Supabase. Se publicó únicamente la copia pública validada en Cloudflare. Preparar un proyecto propio siguiendo [supabase/README.md](../supabase/README.md): cerrar el registro público, aplicar las seis migraciones y el seed, revisar la simulación ETL y cargar los insumos reales. Habilitar solo las cuentas autorizadas del Grupo 10.

Completar las dos variables públicas en `.env` de la raíz y regenerar/publicar:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

Para esta aplicación el ingreso usa correo y contraseña, sin redirecciones OAuth. Si se incorporan invitaciones o recuperación, configurar Site URL y las redirecciones autorizadas en Supabase con la URL HTTPS efectiva; no dejar `localhost` como destino de producción. La aplicación actual no implementa recuperación de contraseña.

Las 98 unidades no se convierten en oficinas por conectar Supabase. Los ambientes aparecerán cuando se cargue el levantamiento de campo. Tampoco se corrigen automáticamente las 15 vías rechazadas ni se confirma la accesibilidad desconocida.

## Verificación reproducible

Desde `web/`:

```powershell
npm run build
npm run lint
npm run typecheck
npm run test
npm run test:pages
```

`test:pages` levanta y detiene Pages en `127.0.0.1:8788`, sin sesión Cloudflare. Verifica las cabeceras reales, la política de seguridad sin infracciones, la instalación según Chromium, mapa, fichas, directorio y sensores controlados; corta la red y vuelve a abrir las 98 carreras. No usa el servidor Vite de localhost del usuario. Las capturas quedan en `salidas/web/fase6-*.png` y el reporte en `web/test-results/pages.json`.

Desde la raíz:

```powershell
python scripts/pruebas_publicacion.py
python scripts/preparar_publicacion.py
python scripts/inspeccionar.py
```

La comprobación de publicación tiene cuatro pruebas con archivos temporales, sin alterar `dist` ni originales. El inspector conserva los SHA-256 de los 40 insumos.

Después de la subida real, reutilizar las pruebas sobre la URL que devuelva Cloudflare:

```powershell
$env:SIG_URL_PUBLICADA = 'https://sig-uagrm-grupo10.pages.dev'
npm run test:pages
Remove-Item Env:SIG_URL_PUBLICADA
```

Esta variable es solo para las pruebas, no para el build. El recorrido de sensores compara la entrada de la copia entregada: si se conecta una base con otro inventario o se elimina esa entrada, revisar ese escenario antes de interpretarlo como un fallo de sensores.

Se comprobó la respuesta pública HTTPS y las cabeceras del despliegue. Queda probar la instalación en el teléfono del grupo, permisos reales de GPS/brújula, orientación frente a una referencia conocida y recorrido a pie. Auth y Storage reales requieren el proyecto Supabase y su cuenta habilitada; la prueba con respuestas controladas de Fase 5 no sustituye esa comprobación.

## Estado verificable

Consulta pública 0.5.0 (29/11/2026): publicada en https://e4b60b4d.sig-uagrm-grupo10.pages.dev/ y en el enlace habitual. Incluye filtros de oficinas en el mapa y actualización automática de MapDir cada 30 segundos, conservando filtros y encuadre. Ver [funcionamiento y revisión](filtros-y-actualizacion-publica.md) y `verificacion-consulta-publica.json` para la evidencia de esta actualización.

Interfaz GPS 0.4.0 (29/11/2026): publicada en https://8103bb8c.sig-uagrm-grupo10.pages.dev/ y en el enlace estable. La administración abre la selección de facultad y carrera, con botones explícitos para registrar o editar oficinas. Ver [corrección de interfaz](correccion-interfaz-gps.md) y `verificacion-interfaz-gps.json` para las comprobaciones de esta actualización.

Actualización 29/11/2026: registro de oficinas GPS y filtros públicos publicados en https://02176fdc.sig-uagrm-grupo10.pages.dev/. Ver [guía y validación](registro-gps-y-filtros.md). Pasaron las comprobaciones HTTPS y la administración real después de publicar.

MapDir ya está conectado en el despliegue https://f24f032a.sig-uagrm-grupo10.pages.dev/. Ver [instalación real y pendientes de cuentas](mapdir.md). El registro público está cerrado; ya no está pendiente crear la base. Los estados siguientes describen las entregas anteriores.

Actualización del 28 de noviembre de 2026: correcciones y pruebas en [revisión de errores](revision-errores-2026-11-28.md). Despliegue actual: https://6cb4eedc.sig-uagrm-grupo10.pages.dev/; enlace público estable sin cambios. Pasaron 50 pruebas de datos, 16 recorridos locales y dos recorridos remotos. El usuario confirmó que todavía no creó Supabase.

Pasaron build, lint y TypeScript; 48 pruebas de datos, cuatro de empaquetado y dos recorridos de Pages local. npm audit reportó cero vulnerabilidades y los 40 originales conservaron sus huellas. El ZIP contiene 22 archivos y aproximadamente 1,17 MB sin comprimir.

La evidencia local se conserva en `verificacion-fase-6.json`. La publicación HTTPS y las pruebas automatizadas remotas están verificadas. Eso no acredita permisos de un magnetómetro físico ni acceso real a Supabase. Los pendientes son el proyecto Supabase y la comprobación en campo, sin inventar ambientes o credenciales.

Referencias: [configuración de Pages](https://developers.cloudflare.com/pages/functions/wrangler-configuration/), [cabeceras](https://developers.cloudflare.com/pages/configuration/headers/), [comportamiento SPA](https://developers.cloudflare.com/pages/configuration/serving-pages/), [límites de archivos](https://developers.cloudflare.com/pages/platform/limits/).

Actualización 0.6.0 (30/11/2026): publicada y comprobada en https://sig-uagrm-grupo10.pages.dev/, despliegue `961903c0`. Añade consultas públicas de atributos Y/O y cruces por cercanía, intersección o edificio compartido; mantiene la actualización de MapDir y los filtros. Guía vigente: [consultas entre capas](consultas-entre-capas.md); evidencia: `verificacion-consultas-capas.json`. El esquema de MapDir ya está instalado y no debe volver a aplicarse. Los pendientes de Supabase descritos en la entrega inicial de este documento son históricos.

Actualización 0.6.1 (30/11/2026): publicada y comprobada en el mismo sitio, despliegue `57f41d4c`. Corrige la clasificación de oficinas y la protección de borradores, añade búsqueda con reintento y teclado, bloqueo del editor GPS durante operaciones, fichas con más atributos y restauración de coincidencias ocultas. Ver [revisión de fiabilidad](revision-fiabilidad.md) y `verificacion-fiabilidad.json`.

Actualización 0.7.0 (1/12/2026): captura GPS desde el celular sin conexión, publicada en el mismo proyecto Pages, despliegue `1e774e31`. Incluye habilitación del teléfono, sesión recordada opcional, cola IndexedDB por cuenta/proyecto, corrección y respaldo, envío al recuperar conexión con la app abierta, códigos idempotentes y control de conflictos. Ver [guía de campo](captura-movil-offline.md), `verificacion-captura-movil.json` y `verificacion-campo-real.json`. MapDir conserva el esquema instalado; no hubo migraciones ni oficinas ficticias en producción.

Actualización 0.7.1 (1/12/2026): restaura **Instalar app** como acceso visible arriba del mapa, con confirmación nativa o instrucciones manuales. Conserva la oferta durante la carga de datos y mantiene el acceso después de cancelar o fallar. Publicada en el mismo proyecto, despliegue `4085e49d`, y verificada en el [enlace principal](https://sig-uagrm-grupo10.pages.dev/), con instalación Chromium, ayuda móvil y reapertura sin conexión. Ver [corrección de instalación](correccion-instalacion.md) y `verificacion-instalacion.json`.

Entrega 0.8.0 (3/12/2026): publicada en el mismo proyecto, despliegue `026dade6`, y verificada con MapDir real. Incluye visor limpio, avisos en Opciones/Datos, contador por encuadre, filtros avanzados y ocho referencias aproximadas de módulos separadas del GPS. Las 34 oficinas confirmadas por el usuario se marcaron como verificadas sin mover sus coordenadas. Quedan 56 carreras sin edificio identificable en la cartografía disponible y cuatro puntos originales fuera de las huellas de edificio, conservados por petición del usuario. Ver [entrega revisada](version-final.md), [inventario](auditoria-ubicaciones-final.json) y `verificacion-version-final.json`. Pasaron 96 pruebas de lógica, 26 recorridos distintos del visor, 11 de administración HTTP controlada, seis del empaquetado y dos recorridos del sitio HTTPS.
