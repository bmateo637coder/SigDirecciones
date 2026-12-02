# Captura móvil sin conexión — 0.7.0

Solicitud del usuario del 1/12/2026: registrar GPS de oficinas desde el celular sin internet y enviarlo a MapDir al reconectar. Sustituye la restricción anterior de administración exclusivamente en línea. No modifica esquema, migraciones ni insumos originales.

## Uso en el teléfono

1. Con internet, abre siempre **https://sig-uagrm-grupo10.pages.dev/**. Si aparece una versión anterior, pulsa **Buscar actualización** y **Actualizar aplicación** después de guardar el formulario abierto.
2. Pulsa **Capturar GPS**, inicia sesión con la cuenta del equipo y marca **Habilitar este teléfono para trabajar sin conexión**. Si ya tienes sesión, pulsa **Habilitar este teléfono**. Espera la carga y el aviso de copia local lista.
3. Instala la aplicación desde **Instalar app**, visible arriba del mapa. Si no aparece la confirmación automática, el botón muestra los pasos del menú del navegador; en iPhone usa **Safari → Compartir → Añadir a pantalla de inicio**. Abre el icono instalado una vez con conexión y habilita ese entorno también si lo solicita. Un navegador y una aplicación instalada pueden tener almacenamientos distintos.
4. En la oficina: **Capturar GPS → facultad → carrera → Usar mi GPS para esta oficina**. Permite la ubicación, revisa precisión y punto, confirma la verificación en campo si corresponde y pulsa **Guardar en este teléfono**. También puedes escribir coordenadas WGS84.
5. Comprueba **Ubicación guardada en este teléfono** y la lista de pendientes. Selecciona otra carrera para seguir capturando. **Corregir captura** permite corregir un pendiente sin duplicarlo. Puedes descargar un respaldo JSON.
6. Al recuperar internet mantén abierta la aplicación. Con sesión válida se sincroniza automáticamente; también tienes **Sincronizar ahora**. Al confirmarse, la captura sale de la cola y aparece en el mapa y directorio compartidos. La comprobación se realiza al reconectar, volver al primer plano y cada 30 segundos con la página visible.

Si la sesión venció sin red, usa **Continuar sin conexión** con el acceso previamente habilitado. Para enviar, inicia sesión con **la misma cuenta** cuando lo solicite. No se verifica una contraseña contra el servidor sin internet ni se guarda la contraseña. MapDir vuelve a comprobar Auth y RLS al enviar.

## Almacenamiento y seguridad

- Capturas pendientes: **IndexedDB del teléfono**, separadas por proyecto y usuario. Se confirma el guardado después de completar la transacción. Todavía no son oficinas compartidas.
- Equipo habilitado: sesión de Supabase y acceso local en el navegador, con consentimiento explícito. Sin esa opción la sesión sigue solo en memoria. Quien tenga acceso al dispositivo puede abrir la captura local: úsalo en tu teléfono personal y bloquea la pantalla.
- Capas públicas: Cache Storage separado, sin JWT ni contraseñas. El service worker precarga recursos propios y datos públicos; no almacena Auth, escrituras, GPS del visitante ni mosaicos OSM.
- **Cerrar sesión** elimina la sesión guardada y bloquea el acceso local; conserva la cola para su propietario. Otra cuenta no ve ni envía esos pendientes.
- El respaldo JSON contiene coordenadas e identificadores de cuenta/proyecto; no contiene tokens ni contraseñas. Consérvalo con cuidado. Sirve para consulta; esta versión no importa archivos automáticamente.

## Envío y conflictos

Un registro nuevo de campo recibe un código estable con sufijo UUID compatible con el modelo. Si un POST llegó pero su respuesta se perdió, se reconoce su contenido en una lectura posterior sin volver a insertarlo. No se usa upsert para sobrescribir oficinas.

Las correcciones conservan `actualizado_en` de la oficina levantada. Antes de enviar se vuelven a validar carrera, tipo OFICINA, sede, coordenadas y edificio con datos actuales. Un cambio concurrente genera **Conflicto · requiere revisión** y conserva la captura. Descarga un respaldo, recarga los datos compartidos y compara antes de descartar el pendiente y registrar una corrección sobre la versión actual. No hay sobrescritura automática.

Web Locks coordina envíos y cambios de la cola entre pestañas. Se comprueba la cuenta antes del lote y de cada escritura. Un error de validación requiere corregir o reintentar esa captura; un fallo de red conserva la operación. Al faltar espacio o abortarse una transacción se conserva el formulario y nunca se afirma que quedó guardado.

## Límites

- Primera habilitación y sincronización necesitan internet. Una instalación sin MapDir sigue siendo de lectura.
- Envío automático con app abierta y visible; no se promete envío con navegador cerrado o teléfono bloqueado. Los pendientes sobreviven al cierre y a actualizaciones normales de la PWA.
- Sin red quedan límites y edificios de la última copia. Fondo OSM, fotos remotas, subir fotos y edición general necesitan conexión. El GPS depende del receptor y los permisos y puede tardar en interiores.
- El navegador puede desalojar datos. Se solicita persistencia cuando está disponible, sin garantizarla. No uses incógnito ni borres datos con pendientes. Conserva respaldos y usa siempre la misma URL estable, cuenta y navegador/aplicación instalada.
- Pruebas con Chromium táctil 390 × 844, GPS controlado, service worker real y red cortada. Falta probar el receptor y la instalación en el teléfono físico del grupo. No se insertan oficinas ficticias en MapDir.

## Verificación

Desde `web/`: `npm run typecheck`, `npm run lint`, `npm test -- --maxWorkers=2`, `npm run test:admin`, `npm run test:campo` y `npm run test:e2e`. Ejecutar suites de navegador en serie.

`test:campo` compila con un proyecto ficticio e intercepta sus peticiones. Ese `dist` es de prueba: recompilar siempre con **npm run release** para publicar. Reportes y capturas en `test-results/` y `../salidas/`, excluidos de Git.

Verificación real de lectura: `npm run test:campo:real` usa SIG_ADMIN_EMAIL y SIG_ADMIN_PASSWORD del `.env` local para comprobar Auth, reapertura offline y bloqueo al salir sobre la URL HTTPS estable. No pulsa guardar ni modifica oficinas; revoca la sesión aislada al terminar y genera `plan/verificacion-campo-real.json`, sin credenciales. La compilación de publicación rechaza expresamente el proyecto ficticio de las pruebas.

Referencias: [sesiones de Supabase](https://supabase.com/docs/reference/javascript/auth), [comprobación de usuario](https://supabase.com/docs/reference/javascript/auth-getuser), [transacción IndexedDB completa](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event), [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API).
