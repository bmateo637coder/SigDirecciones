# Fase 1 — Base espacial en Supabase

**Actualización MapDir:** las seis migraciones y el seed ya están aplicados a la cuenta real. No repetir la instalación. El registro público está cerrado; ver [estado de conexión](../plan/mapdir.md). Las instrucciones siguientes se conservan como guía para instalaciones nuevas.

Los scripts se prepararon para un proyecto propio del Grupo 10, con PostgreSQL 17, PostGIS, pgRouting y unaccent. No contienen credenciales y no han creado ni cambiado una base en tu cuenta.

## Primer paso manual: cerrar el registro público

Abre el proyecto de Supabase y entra en **Authentication → Sign In / Providers**. Desactiva **Allow new users to sign up** y guarda. No desactives el inicio de sesión por correo y contraseña: el equipo seguirá entrando con cuentas invitadas. El SQL no modifica esta configuración del servicio Auth.

Después crea las cuentas del equipo por invitación desde Authentication → Users. No compartas contraseñas de base ni service_role con la aplicación web.

La [configuración oficial de Auth](https://supabase.com/docs/guides/auth/general-configuration) explica la opción de registro. La creación de usuarios y el inicio de sesión HTTP deberán comprobarse al integrar el frontend, no se simulan como si ya estuvieran probados.

## Ejecutar las migraciones en SQL Editor

Usa una base nueva de este proyecto. Estos archivos crean el modelo: no se deben ejecutar encima de tablas de otra aplicación o de un esquema existente que no se haya contrastado. Cada migración es transaccional; si falla, corrige la causa antes de pasar a la siguiente. No repitas una migración ya aplicada: las tablas y funciones no se borran ni reemplazan silenciosamente.

Abre **SQL Editor → New query**, pega el contenido del archivo correspondiente y pulsa Run. Repite con un archivo por consulta y en este orden:

1. `migrations/0001_extensiones.sql`: instala las tres extensiones en `extensions`. Si ya están en otro esquema, se detiene sin moverlas ni borrar datos.
2. `migrations/0002_modelo.sql`: crea las 14 tablas, claves, checks e índices.
3. `migrations/0003_reglas.sql`: instala las reglas de ubicación, auditoría, jerarquía, fotos y topología de la red.
4. `migrations/0004_vistas.sql`: publica las vistas de lectura y control de calidad.
5. `migrations/0005_funciones.sql`: crea las tres RPC de consulta.
6. `migrations/0006_seguridad.sql`: activa RLS, concede permisos mínimos y configura el bucket `fotos`.
7. `seed/0100_catalogos.sql`: carga los 22 temas y 40 tipos. Este seed sí puede repetirse sin duplicar.

Las siglas no entregadas se identifican con G01, G03, etc., como **propuesta provisional**; DIRCAR es la propuesta explícita del prompt. RECT2, DTIC y BIBLIO son ejemplos publicados en el modelo, no una lista oficial completa. Confirmar los códigos antes de intercambiar datos o subir fotos definitivas; cambiar una sigla después implica revisar rutas de Storage. El seed no sobreescribe el código de un grupo ya existente.

No se cargan sedes, edificios, carreras ni oficinas reales en Fase 1. Los datos se cargarán por el ETL de Fase 2.

## Comprobación de instalación, solo lectura

```sql
select current_setting('server_version') as postgres;
select e.extname,e.extversion,n.nspname
from pg_extension e join pg_namespace n on n.oid=e.extnamespace
where e.extname in ('postgis','pgrouting','unaccent');

select count(*) as grupos from public.grupo; -- 22
select count(*) as tipos_leyenda from public.v_leyenda; -- 40
select c.relname,c.relrowsecurity
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'; -- 14 tablas, todas con RLS
```

`v_ambiente` y `v_punto_interes` quedan vacías hasta cargar puntos reales. `buscar()` puede devolver una unidad sin longitud/latitud cuando su oficina no está levantada. No se fabrica una ubicación.

## Pruebas SQL

`pruebas.sql` usa datos **sintéticos**, y se ejecuta en una transacción que termina con ROLLBACK. Se niega a comenzar si ya hay edificios, ambientes o vías, para no mezclar pruebas con levantamientos. Ejecútalo en otro proyecto de pruebas o usa la base local aislada de abajo. No ejecutes los scripts de simulación de Storage contra Supabase: son responsabilidad exclusiva del corredor local.

Para repetir las pruebas locales en Windows, desde la raíz del repositorio:

```powershell
python scripts/preparar_postgres_pruebas.py
python scripts/probar_sql.py
```

La preparación descarga aproximadamente 420 MB de binarios oficiales de EDB y OSGeo en `salidas/`, ignorado por Git. No instala servicios ni modifica PostgreSQL global. El bundle OSGeo utilizado omite tres dependencias de libcurl: el preparador las copia desde Git para Windows si están instaladas. No modifica Git.

El corredor crea una base nueva en un clúster propio, vinculado solo a 127.0.0.1 en un puerto libre. Aplica las seis migraciones, repite el seed y ejecuta los casos SQL. Finalmente detiene su servidor. No lee DATABASE_URL ni toca una base externa. El log está en `salidas/postgres-pruebas/pruebas.log`; la evidencia resumida se genera en `plan/verificacion-fase-1.json` únicamente tras pasar las pruebas.

PostgreSQL, PostGIS y pgRouting son reales. Las tablas mínimas de Storage y los roles anon/authenticated del corredor permiten probar las políticas SQL; no prueban el servicio HTTP de Storage, los correos de invitación ni el inicio de sesión real de Supabase.

## Contratos de la aplicación

Son contratos de salida de funciones, no columnas añadidas al modelo común:

- `buscar(texto)`: capa, id, código, texto_resultado, tipo, edificio, sede, lon, lat y relevancia. Sin tildes ni diferencia de mayúsculas; hasta 100 resultados. Las unidades sin ambiente conservan coordenadas nulas.
- `cercanos_en_direccion(lon,lat,rumbo_grados,apertura_grados=30,radio_m=80)`: ambientes y puntos dentro de un cono de apertura total de 30° por defecto, ordenados por distancia. `rumbo_grados=NULL` devuelve cercanos por radio para dispositivos sin brújula. Norte 0°, este 90°, giro horario. Radio máximo 1000 m.
- `ruta(o_lon,o_lat,d_lon,d_lat,solo_accesible=false,radio_m=15)`: GeoJSON, longitud en metros, tiempo en segundos a 1.2 m/s, infraestructura de emergencia próxima y advertencias. Dijkstra recorre las líneas reales, incluso cuando su sentido de digitalización es inverso al recorrido.

La ruta conecta coordenadas con nodos a menos de 100 m. Estos conectores son aproximados, se miden en el resultado y no aseguran que exista una puerta o paso libre. Si no hay red cercana o conectividad, la función devuelve un error claro. No se dibuja una línea recta entre sedes para fingir un recorrido.

`solo_accesible=true` utiliza únicamente tramos con accesible=true: no trata un dato vacío como confirmación de accesibilidad. Los centros de atención se obtienen de ambientes CONSULTORIO/ENFERMERIA, conforme a la distinción del modelo; extintores, botiquines y salidas se obtienen de punto_interes.

La topología usa extremos exactamente coincidentes. No corrige ni corta cruces durante la importación; las vías deben estar digitalizadas con snapping y cortadas en cada cruce. Los IDs de nodos se conservan mientras se utilicen, y se eliminan los nodos huérfanos. Las reconstrucciones se serializan para no mezclar escrituras concurrentes. En Fase 2 se hará carga por lotes para evitar reconstruir una vez por entidad.

## Seguridad aplicada

Lectura pública para anon y authenticated. Solo el equipo autenticado escribe; en las tablas con grupo_id puede insertar, actualizar o borrar aportes del grupo 10. Las facultades de grupo 9 permanecen de solo lectura desde la app. Los catálogos pueden ser administrados por el equipo. Grupo y via_nodo no se editan desde clientes: el primero se coordina por seed/administración y el segundo es derivado.

Las vistas usan `security_invoker=true`, siguiendo las [indicaciones oficiales de RLS](https://supabase.com/docs/guides/database/postgres/row-level-security). Las tres RPC son SECURITY INVOKER. La reconstrucción interna de nodos usa SECURITY DEFINER con search_path fijo y no es ejecutable por visitantes ni directamente por el frontend.

`fotos` permite lectura pública. Subir, mover o borrar exige sesión y una ruta del grupo 10 con código de elemento existente. El límite es 10 MB y admite JPEG, PNG y WebP. La fila foto exige exactamente un dueño, y solo una foto principal por elemento. [Referencia de políticas de Storage](https://supabase.com/docs/guides/storage/security/access-control).

Este proyecto usa una base propia y cuentas invitadas del Grupo 10; no introduce una tabla de usuarios/grupos ni inventa membresías. Una integración futura de los 22 grupos con cuentas diferentes requerirá acordar su política de autorización antes de abrir escrituras compartidas.

## Compatibilidad con el modelo

- No se añaden geom ni verificado_en a unidad. No se añade verificado_en a sede o edificio. Se conserva el esquema específico del documento y el diagrama frente a la frase general del prompt.
- `via_nodo` contiene solo id y geom, como el diagrama.
- Los códigos de datos aceptan mayúsculas, números y guiones. Los catálogos aceptan guion bajo porque el propio modelo fija SALA_COMPUTO, PASILLO_TECHADO, SALIDA_EMERGENCIA, etc. No se renombran esos tipos.
- No se crean edificios faltantes, oficinas, extintores ni fotos ficticias. La oficina compartida entre varias carreras sigue pendiente de coordinación porque ambiente tiene una sola unidad_id.

No hay pasos de Cloudflare en esta fase y todavía no existe código web al que aplicar npm build/lint/tsc.
