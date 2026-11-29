# Conexión real de MapDir

El 28 de noviembre de 2026 se conectó el proyecto `iaapvrahorlttfczchlk` mediante Session pooler con TLS. Las credenciales permanecen en `.env`, ignorado por Git. No copiar DATABASE_URL al frontend ni a Cloudflare.

Se aplicaron las seis migraciones y el seed sobre una base pública vacía. La simulación revirtió sus filas antes de la carga confirmada: 1.042 registros aceptados y 15 vías rechazadas por discrepancia de sede. MapDir conserva 98 carreras, 18 facultades, tres sedes, 193 edificios, 39 áreas, 690 vías y una entrada. Hay cero ambientes: las oficinas siguen pendientes de levantamiento.

## Administración y cuentas

Inicialmente Auth informó `disable_signup=false`: se suspendieron temporalmente las escrituras hasta que el usuario cerró el registro. Después se verificó `disable_signup=true` y cero usuarios existentes; se restauraron los permisos INSERT/UPDATE/DELETE de `authenticated` y las tres políticas Storage a `TO authenticated`. RLS sigue activo. No volver a ejecutar las migraciones sobre las tablas ya instaladas.

Para completar las pruebas de administración:

1. Mantener cerrado «Allow new users to sign up».
2. En Authentication → Users, invitar únicamente a integrantes del equipo. Configurar la URL pública del sitio en Authentication → URL Configuration antes de enviar invitaciones.
3. Probar inicio/cierre de sesión y una edición autorizada, además de Storage real. Esas operaciones no se presentan como verificadas por las pruebas públicas.

### Comprobación real de la cuenta

El usuario confirmó la creación de su cuenta en Authentication. Para verificarla, completar únicamente en `.env` local `SIG_ADMIN_EMAIL` y `SIG_ADMIN_PASSWORD`, con el correo y contraseña de ese usuario (no la contraseña PostgreSQL). Estas variables no usan el prefijo VITE y no entran al cliente web. No enviar sus valores por chat ni guardarlos en Git. Si la contraseña contiene `#`, escribir su valor entre comillas en `.env`.

Desde `web/`, ejecutar `npm run test:admin:real`. El comprobador usa la clave pública con una sesión de usuario; no requiere service_role ni modifica auth.users por SQL. Sin credenciales termina antes de realizar escrituras.

Comprueba registro cerrado, login real, rechazo de escrituras anónimas y de otro grupo, guardado autorizado conservando el nombre de una carrera, subida/lectura de una imagen temporal con ficha y acceso/calidad/cierre de sesión desde Chromium. El guardado actualiza la fecha de modificación de la carrera. No cambia nombres ni geometrías. La ficha y archivo temporales se retiran al terminar, también si falla una comprobación posterior; cualquier fallo de limpieza se informa con su ID o ruta.

Solo una ejecución completamente correcta genera `plan/verificacion-admin-real.json`, sin correo, contraseña ni JWT. No genera trazas ni capturas con credenciales. No confundir esta comprobación con las pruebas HTTP simuladas de `test:admin`.

Estado actual (28/11/2026): tras corregir la contraseña local pasó la comprobación completa. Se verificaron Auth, protección de escritura anónima y del Grupo 9, guardado del Grupo 10 conservando el nombre, Storage con ficha y lectura pública, login/calidad/logout en la web publicada y eliminación del archivo y ficha temporales. Evidencia: [verificacion-admin-real.json](verificacion-admin-real.json). No se cambiaron nombres ni geometrías; el guardado actualizó la fecha de modificación de una carrera.

## Carga remota y pruebas

La RPC `ruta` respondió HTTP 200 usando la red real (20,7 m en el tramo consultado). La primera prueba de navegador encontró una carga superior al límite: se detectaron peticiones adicionales para comprobar páginas vacías. El adaptador ahora solicita el conteo exacto y termina al alcanzar ese total, manteniendo la paginación si el servidor reduce el tamaño de página. Cuando no se recibe conteo conserva el recorrido hasta la página vacía. Se comprueban ambas variantes con una capa de 1.201 registros y páginas de 500. El límite de carga de la aplicación sigue en 20 segundos; la prueba de visualización espera hasta 25 segundos para observar también su resultado.

La evidencia sin contraseñas está en [verificacion-mapdir.json](verificacion-mapdir.json). Los reportes de carga locales están en `salidas/etl/mapdir-simulacion.json` y `salidas/etl/mapdir-carga.json`.

## Publicación

Sitio actualizado: https://sig-uagrm-grupo10.pages.dev/. Despliegue inmutable: https://f24f032a.sig-uagrm-grupo10.pages.dev/. La compilación incorpora únicamente la URL y la clave pública; las cabeceras CSP permiten el origen concreto de MapDir. DATABASE_URL permanece fuera del build. Pasaron 51 pruebas de datos, lint, TypeScript y los dos recorridos locales de Pages con Supabase real.

La conexión inicial del navegador a veces superó el límite de 20 segundos en este equipo. Las pruebas de publicación ahora verifican también el reintento explícito, una sola vez, si aparece ese aviso; cualquier error de esquema o permisos sigue haciendo fallar la prueba. No se amplió el límite de la aplicación ni se oculta la elección de copia local.

Pasaron también los dos recorridos sobre HTTPS público con MapDir: carga remota, búsqueda RPC, 98 carreras, CSP, instalación Chromium, sensores controlados y elección de copia de lectura sin red. Auth/Storage se comprobaron posteriormente con la cuenta del equipo, como consta arriba. Los sensores de un teléfono físico siguen pendientes.
