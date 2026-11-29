# Fase 1 — SQL del modelo común

Fecha: 27 de noviembre de 2026. Estado: implementación y prueba local completas; pendiente de revisión del usuario antes de Fase 2. No se modificaron datos/ ni docs/. No se hizo push ni despliegue.

## Entrega

Se crearon seis migraciones en supabase/migrations, el seed de catálogos, supabase/pruebas.sql, la guía supabase/README.md y dos scripts de preparación y ejecución local.

Las 14 tablas corresponden al documento y al diagrama: grupo, sede, edificio, unidad, tipo_ambiente, ambiente, tipo_punto, punto_interes, tipo_area, area, tipo_via, via, via_nodo y foto. No se añadieron columnas para resolver asuntos aún no acordados, como oficinas compartidas.

Se implementaron:

- Claves, formato de códigos, tipos de geometría WGS84, índices espaciales y referencias entre tablas.
- Sede automática, control de pisos y tolerancia de 10 m para ambientes y puntos asociados a edificios. El error informa la distancia.
- Superficies y longitudes en metros con geography; centro del edificio dentro del polígono.
- Auditoría, jerarquía de unidades sin ciclos y fotos con un solo dueño y una principal como máximo.
- Topología por extremos exactos, actualización de nodos al cambiar vías y retiro de nodos huérfanos.
- Vistas de leyenda, fichas y control de calidad con security_invoker.
- Buscar sin tildes, cono de visión con azimut geográfico y Dijkstra sobre geometrías reales.
- RLS, lectura pública, escrituras del equipo sobre su grupo y políticas SQL del bucket fotos.

## Evidencia

El corredor scripts/probar_sql.py aplicó las seis migraciones a una base nueva y ejecutó el seed dos veces sin duplicados. Pasaron **58 pruebas SQL** con PostgreSQL 17.9, PostGIS 3.7.0 y pgRouting 4.0.1. El resultado reproducible está en verificacion-fase-1.json.

Las pruebas incluyen: punto a aproximadamente 15 m rechazado; punto a 8 m aceptado y visible en control; piso inexistente rechazado; geometría inválida rechazada; nodo derivado no alterable manualmente; ruta corta de aproximadamente 100 m y alternativa accesible de aproximadamente 200 m; exclusión de accesibilidad desconocida; extintor y consultorio próximos; cono hacia este frente a oeste; falta de conectividad; consultas con coordenadas vacías cuando no hay oficina; subida anónima denegada; escritura en carpeta ajena denegada; y preservación de unidades del grupo 9.

Los escenarios son sintéticos y terminan con ROLLBACK. El servidor de prueba se vincula solo a loopback y se detiene al finalizar. No se consultó ni cambió ninguna base externa.

## Límites de la comprobación

Se ejecutaron PostgreSQL, PostGIS y pgRouting reales. Storage se comprobó mediante tablas mínimas de prueba y roles SQL con RLS; no se probó el servicio HTTP de Supabase, Auth, correos de invitación ni archivos subidos realmente. Esos flujos se comprobarán al conectar la cuenta y el frontend.

La versión de las extensiones de la cuenta Supabase puede diferir de las usadas localmente. La guía incluye consultas para revisar esa instalación. No se afirma haber probado esta entrega en una cuenta Supabase remota.

No hay frontend aún: npm build/lint/tsc no aplican a la entrega SQL. La ejecución de migraciones y las pruebas SQL son la validación de esta fase.

## Interpretaciones documentadas

- Unidad no tiene geom ni verificado_en; sede y edificio tampoco reciben verificado_en. Se respetó la tabla específica y el diagrama, frente a la frase genérica del prompt.
- via_nodo tiene id y geom según el diagrama.
- Los tipos de catálogo conservan los códigos con guion bajo del modelo, como SALA_COMPUTO o SALIDA_EMERGENCIA. Los códigos de entidades usan mayúsculas, números y guiones.
- Las siglas desconocidas se señalan como propuestas G01, G03, etc. DIRCAR viene propuesto por el prompt. No se presentan como una lista oficial.
- Las respuestas JSON de las RPC son contratos de la aplicación, no columnas nuevas.
- Los puntos médicos son ambientes CONSULTORIO/ENFERMERIA; no se inventó un tipo_punto adicional para un lugar de atención.
- Las rutas accesibles solo usan tramos confirmados como accesibles. Si el nodo más cercano no tiene conexión apta, no se elige otro nodo para simular accesibilidad.
- Los conectores entre las coordenadas y la red tienen un máximo de 100 m y se identifican como aproximados: no verifican accesos a edificios.

## Cómo revisar

Desde la raíz del repositorio:

```powershell
python scripts/preparar_postgres_pruebas.py
python scripts/probar_sql.py
```

La primera preparación descarga unos 420 MB de binarios oficiales a salidas/, sin instalación global. Las ejecuciones siguientes de las pruebas reutilizan esos binarios.

Para Supabase, comenzar desactivando Allow new users to sign up en Authentication → Sign In / Providers. Después ejecutar los archivos en el orden de supabase/README.md. No se necesita Cloudflare todavía. No introducir la contraseña de la base ni service_role en variables VITE_.

## Pendiente para las siguientes fases

Coordenadas de oficinas, equivalencias de los ocho módulos faltantes, validación de las siglas con Rectorado (2), ubicación de infraestructura de emergencia y la política de oficinas compartidas siguen pendientes. No se rellenaron con datos supuestos.

Se respeta el punto de revisión del prompt: «Trabaja por fases y detente al final de cada una». No se inició el ETL de Fase 2.
