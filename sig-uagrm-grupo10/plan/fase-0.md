# Fase 0 — Estructura y revisión de insumos

Revisión: 27 de noviembre de 2026. Registro histórico de la entrega de Fase 0. Las fases 0 a 5 están completas; el estado más reciente es la [publicación de Fase 6](fase-6.md), verificada sobre HTTPS; Supabase y campo siguen pendientes. Las entregas anteriores están en [fase-1.md](fase-1.md), [fase-2.md](fase-2.md) y [fase-3.md](fase-3.md).

## Base de trabajo

Se adopta `PROMPT_CLAUDE_CODE.md` entregado por el usuario. Las copias del prompt en la raíz del workspace y en este proyecto son idénticas. Se leyó el modelo común completo, el documento de Direcciones de carrera, la guía de capas y el diagrama de datos. Se inspeccionaron campos y registros reales de SHP y CSV.

No se modifica la versión `../uagrm-mapa` ni su publicación. Sus coordenadas derivadas de mapas web y su restricción rectangular no se trasladan a la aplicación nueva.

La fuente del esquema es `docs/modelo-comun.md`. El diagrama adjunto aclara tipos y claves; por ejemplo, `via_nodo` tiene `id INTEGER` y `geom Point,4326`, sin inventar columnas. Los documentos describen una base probada por Rectorado (2), pero no se entregó el script SQL original de esa base.

## Estructura preparada y propuesta

```text
sig-uagrm-grupo10/
  AGENTS.md                 instrucciones para Codex
  CLAUDE.md                 resumen, comandos y reglas para próximas sesiones
  README.md                 estado, arquitectura y revisión local
  PROMPT_CLAUDE_CODE.md      guía recibida, conservada
  .gitignore
  .env.example              variables vacías
  docs/                     originales, sin cambios
  datos/                    originales, sin cambios
  plan/
    fase-0.md
    inspeccion.json         inventario y advertencias
    insumos.sha256.json     huellas de los 40 archivos originales
  scripts/
    inspeccionar.py
    requirements-inspeccion.txt
  supabase/
    migrations/             reservado; sin SQL todavía
    seed/                   reservado; sin catálogos todavía
  etl/                      reservado para Fase 2
  web/                      reservado para React/Vite
```

En Fase 1 se crearán las seis migraciones solicitadas, catálogos, guía Supabase y pruebas SQL. En Fase 2 se desarrollarán la carga y el reporte espacial completo. La web se implementará por las fases 3 a 5. La publicación se realizará en Fase 6, en Cloudflare Pages.

## Inventario comprobado

| Insumo | Registros | Observación |
| --- | ---: | --- |
| sede | 3 | CU, CAMPUS y VALLECITO |
| edificio | 193 | Geometría de polígono; datos de plantas y accesibilidad por completar |
| area | 39 | Áreas deportivas, parqueos, plazas y áreas verdes |
| via | 705 | Líneas simples; cero entidades multipartes |
| ambiente_referencia | 17 | Todos sin CODIGO: solo referencia, no ambientes reales |
| punto_interes | 1 | Entrada CU-ENT01; no equivale a inventario de emergencia |
| facultades.csv | 18 | Unidades de tipo facultad; autoría prevista grupo 9 |
| unidad_carreras_grupo10.csv | 98 | Unidades de tipo carrera; autoría prevista grupo 10 |
| ubicacion_direcciones.csv | 98 | Ubicación textual; 15 marcadas pendientes |

Los códigos no vacíos inspeccionados en SHP no tienen duplicados. Los códigos de carrera cumplen el formato y todos sus prefijos encuentran una facultad padre. Hay tres carreras sin nombre de responsable: FAICHI-ZOO, FP-EI y FP-ELN. La revisión no verifica la vigencia de los demás responsables.

## Decisiones del nuevo proyecto

- Una carrera es una `unidad` sin geometría; su oficina es un `ambiente` con punto levantado en campo.
- No se convierte el centro de un edificio, una facultad o el encuadre de un mapa web en una oficina real.
- Directorio de 18 facultades y 98 carreras. Provincias con localidad y sin botón de mapa cuando no tengan ambiente.
- Mapa inicial en Ciudad Universitaria; selector de las tres sedes de los SHP. El área la definen esas geometrías, no los límites rectangulares de la aplicación anterior.
- Leaflet en la web; ArcMap en la digitalización y el plano. Es la tecnología del nuevo prompt, que reemplaza el visor ArcGIS de la versión anterior.
- `ambiente_referencia` queda fuera de la carga de `ambiente`.
- PADRE de carrera se obtiene del prefijo de CODIGO. El ETL transforma códigos a claves; no agrega columnas al modelo.
- ALIAS y SERVICIOS aceptarán arreglo PostgreSQL y listas separadas por punto y coma.
- AREA_M2 y LONG_M de los SHP se descartan al cargar: los calcula la base con geography.
- El esquema del diagrama no contiene `verificado_en` en todas las tablas. No se añadirá indiscriminadamente a unidad, sede o edificio por interpretar una frase general del prompt; cualquier discrepancia se resolverá antes de SQL.

## Hallazgos que afectan las siguientes fases

1. **Oficinas sin coordenadas:** no se entregó ambiente.shp. El mapa debe mostrar infraestructura real y los ambientes solo cuando se levanten. Los tres puntos de prueba solicitados se crearán en Fase 2 y quedarán fuera del flujo de producción.
2. **Códigos de edificios pendientes:** ubicación_direcciones menciona M214, M219, M228, M236, M244, M263, M283 y M284, ausentes como CODIGO exacto en edificio.shp. No crear edificios ficticios ni asignar un polígono por proximidad sin verificar. Coordinar correspondencias con quien mantiene la capa base.
3. **Red separada:** la inspección por extremos exactos encontró 566 nodos y 9 componentes (338, 176, 38, 4, 2, 2, 2, 2 y 2 nodos). Parte de la separación corresponde a sedes distintas. Esto no demuestra rutas completas ni valida cruces o snapping; la Fase 2 debe localizar y reportar los componentes por sede.
4. **Accesibilidad incompleta:** S/N vacíos no equivalen a S. No prometer recorridos accesibles cuando la red no está relevada.
5. **Oficinas compartidas:** el documento del grupo indica un solo ambiente cuando dos carreras comparten oficina, pero el modelo tiene una sola unidad_id por ambiente. No agregar una tabla intermedia ni una segunda FK sin acuerdo con Rectorado (2); aclarar ese caso si aparece en el levantamiento.
6. **Reglas generales frente a tablas concretas:** hay que contrastar el requisito global de verificado_en con los campos de cada tabla. Priorizar el modelo; consultar antes de agregar campos que no existen.
7. **Siglas de grupos:** DIRCAR es una propuesta para grupo 10. Falta confirmar la sigla y la lista oficial de códigos de los otros grupos antes del seed definitivo; el modelo solo muestra algunos ejemplos.
8. **Credenciales:** no se solicitó ni creó una base externa. Solo existen variables vacías. No se requieren credenciales ni cambios manuales en esta fase.

## Cómo revisar esta fase

```powershell
Set-Location 'D:\A_tareas_u_MATEO\proyecto SIG\sig-uagrm-grupo10'
python -m pip install -r scripts/requirements-inspeccion.txt
python scripts/inspeccionar.py
Get-Content -Encoding UTF8 plan/fase-0.md
```

La inspección compara SHA-256 de los archivos originales y se detiene si detecta cambios. Los resultados se escriben en plan/.

No hay pasos en Supabase o Cloudflare en Fase 0. No hay todavía frontend, por lo que build, lint y tsc no aplican; se configurarán y ejecutarán al crear Vite. La fase no se presenta como una aplicación funcional.

## Punto de revisión

El prompt solicita: «Trabaja por fases y detente al final de cada una». Se entrega esta estructura antes de escribir SQL. Para comenzar Fase 1 se requiere la revisión del usuario y resolver las discrepancias del esquema, sin inventar columnas.
