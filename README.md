# SIG Direcciones — UAGRM, Grupo 10

Repositorio compartido del proyecto de Sistemas de Información Geográfica para las direcciones de carrera de la UAGRM.

**Aplicación actual:** [Mapa UAGRM](https://sig-uagrm-grupo10.pages.dev/).

La revisión **0.10.0** corrige filtros al cambiar de sede, botones del directorio, búsqueda con varias ubicaciones, consultas sin conexión y conservación del punto editado ante errores de guardado. La auditoría conserva los 34 GPS del usuario; las discrepancias documentales de Campus no añaden oficinas ficticias ni trasladan sus puntos.

Ver [revisión de Campus y del sistema](sig-uagrm-grupo10/plan/revision-campus-y-sistema.md).

La entrega **0.9.2** ubica las **98 carreras** en diez sedes: 34 oficinas GPS verificadas en campo y 64 puntos con verificación cartográfica dentro del edificio y de la sede. La revisión cartográfica no confirma el despacho exacto. Todas usan el mismo marcador azul y la capa común de oficinas; los filtros y las fichas distinguen el método de verificación. Incluye contador por encuadre y cruces entre capas, con mapa disponible desde cada carrera. Ver [cobertura completa y fuentes](sig-uagrm-grupo10/plan/cobertura-completa-oficinas.md).

La consulta pública permite filtrar oficinas en el mapa y carreras en el directorio. Con conexión, recibe los cambios del equipo automáticamente cada 30 segundos y al volver a la página. Ver [filtros y actualización de datos](sig-uagrm-grupo10/plan/filtros-y-actualizacion-publica.md).

La versión **0.6.0** añade consultas de atributos en todas las capas, condiciones Y/O y cruces por cercanía, intersección o edificio compartido. Los resultados se resaltan en el mapa y se pueden descargar como GeoJSON, sin iniciar sesión. Ver [guía de consultas entre capas](sig-uagrm-grupo10/plan/consultas-entre-capas.md).

La versión **0.6.1** mejora la fiabilidad: protección de borradores, controles bloqueados durante guardados, clasificación común de oficinas, búsquedas con reintento y teclado, fichas con más atributos y restauración de coincidencias ocultas. Ver [revisión y correcciones](sig-uagrm-grupo10/plan/revision-fiabilidad.md).

## Qué carpeta usar

- **`sig-uagrm-grupo10/`**: proyecto vigente. Contiene la web, el esquema SQL, scripts ETL, capas originales, documentación y pruebas.
- **`UAGRM_capas_base_OSM/`** y su ZIP: capas geográficas entregadas.
- Los documentos Word, Excel y PDF de la raíz son los insumos del proyecto.
- **`uagrm-mapa/`**, los archivos **`uagrm-deploy*.tar.gz`** y **`sig-uagrm-grupo10.zip`** son versiones o paquetes anteriores; no usarlos como código vigente ni como fuente de ubicaciones de oficinas.

Se conserva la organización de la carpeta original. Los respaldos no se han eliminado.

## Probar la web

Necesitas Node.js y npm. Después de clonar este repositorio:

```powershell
cd sig-uagrm-grupo10/web
npm ci
npm run dev
```

Abre la dirección que imprime Vite, normalmente `http://127.0.0.1:5173`. Sin credenciales se puede revisar la copia pública de lectura. Las dependencias y compilaciones se regeneran y no están incluidas en Git.

Para conectar con MapDir, copiar `sig-uagrm-grupo10/.env.example` a `sig-uagrm-grupo10/.env` y configurar las variables públicas de Supabase siguiendo [la guía de la web](sig-uagrm-grupo10/web/README.md). Compartir credenciales administrativas por un canal privado, nunca mediante commits, issues o archivos del repositorio. No hace falta una contraseña de base de datos para consultar la web pública.

## Registrar ubicaciones reales

En la aplicación publicada: **Administrar → iniciar sesión → Ubicaciones GPS → facultad → carrera → Guardar ubicación**. Se puede escribir latitud/longitud, marcar el mapa o usar GPS estando en la oficina. Ver [el recorrido completo](sig-uagrm-grupo10/plan/correccion-interfaz-gps.md).

Las ubicaciones se guardan en **Supabase, proyecto MapDir** (PostgreSQL/PostGIS), y las fotos en Supabase Storage. **Cloudflare Pages** aloja la web. **GitHub** guarda los archivos del proyecto, su código y su historial; no es una copia en tiempo real de los registros de Supabase.

El esquema y la carga de MapDir ya están instalados. **No volver a ejecutar las migraciones o el seed sobre la base compartida.** No inventar coordenadas de oficinas ni editar los originales de `sig-uagrm-grupo10/docs/` y `sig-uagrm-grupo10/datos/`.

## Trabajo en equipo

Clonar el repositorio completo, crear una rama para cada cambio y proponerlo mediante un pull request. Antes de trabajar, sincronizar los cambios del equipo. No subir `.env`, contraseñas, tokens, `node_modules`, compilaciones o bases locales de pruebas.

Este repositorio comienza con una copia de los archivos actuales; los historiales Git locales anteriores permanecen en la computadora original y no se publican como repositorios anidados.

Documentación adicional: [proyecto actual](sig-uagrm-grupo10/README.md), [visor](sig-uagrm-grupo10/web/README.md), [ETL](sig-uagrm-grupo10/etl/README.md) y [base de datos](sig-uagrm-grupo10/supabase/README.md).
