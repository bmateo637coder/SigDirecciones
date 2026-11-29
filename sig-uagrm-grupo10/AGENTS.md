# Instrucciones del proyecto

Seguir `CLAUDE.md` y `PROMPT_CLAUDE_CODE.md` como guía adoptada por el usuario.
No modificar `docs/` ni `datos/`. Usar `docs/modelo-comun.md` como fuente del esquema.
Trabajar por fases y detenerse al final de cada fase para revisión del usuario.
Fases 0 a 5 completas. Fase 6 autorizada: publicado y verificado en https://sig-uagrm-grupo10.pages.dev/. Leer plan/fase-6.md. No volver a pedir autorización de fase ni recrear el proyecto. Actualizaciones del mismo sitio autorizadas dentro del trabajo solicitado; no hacer push ni modificar la versión anterior. MapDir ya tiene esquema, seguridad y carga real: leer plan/mapdir.md y plan/verificacion-mapdir.json. Registro público cerrado. El usuario creó su cuenta; está confirmada y no bloqueada. Auth, RLS, guardado, Storage y login/calidad/logout en navegador real verificados; evidencia en plan/verificacion-admin-real.json. Quedan pendientes levantamiento de oficinas y teléfono físico. Comprobador disponible: npm run test:admin:real desde web; credenciales SIG_ADMIN_* solo en .env. Nunca repetir migraciones ya aplicadas.

Actualización 2026-11-29: registro GPS de oficinas desde la web y filtros públicos; leer plan/registro-gps-y-filtros.md y plan/verificacion-registro-gps.json. Mantener validación dentro de sede al crear y editar; las coordenadas pertenecen a ambiente, nunca a unidad. No sustituir referencias documentales por coordenadas.

Interfaz 0.4.0: administración abre Ubicaciones GPS; facultad → tarjeta de carrera → registrar/editar → Guardar ubicación, con refresco automático del mapa y directorio. Datos, fotos y calidad tienen pestañas propias. Leer plan/correccion-interfaz-gps.md y plan/verificacion-interfaz-gps.json. No confundir el editor general con el formulario GPS ni crear oficinas ficticias para demostrar el guardado real.
