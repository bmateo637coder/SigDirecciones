# Consulta pública y actualización de oficinas — 0.5.0

## Recorrido para visitantes

No se necesita iniciar sesión para consultar. En **Mapa → Explorar mapa** se puede elegir sede y combinar **Buscar oficina**, **Facultad de las oficinas** y **Verificación de las oficinas**. Los puntos cambian al escribir o seleccionar; **Limpiar filtros de oficinas** restaura el conjunto. La búsqueda admite varias palabras, sin distinguir mayúsculas o tildes, e incluye carrera, código, responsable, cargo, referencia, teléfono y horario.

La capa se llama **Oficinas de carrera y ambientes**. Las oficinas del Grupo 10 vinculadas a una carrera y de tipo OFICINA se reconocen como direcciones. Otros ambientes siguen disponibles como infraestructura de referencia, pero un aula no se cuenta como oficina. Las categorías y los colores se leen de los catálogos comunes.

El contador del mapa indica cuántas oficinas coinciden en la sede actual. Si no hay ninguna, se explica que faltan ubicaciones GPS y se ofrece abrir el directorio. Se conservan todas las carreras, tengan o no una oficina levantada. Las referencias documentales no se convierten en puntos.

En **Directorio** se combinan texto, facultad, sede con oficina, disponibilidad de GPS, verificación y correo. Los contadores y las tarjetas cambian al instante. Las búsquedas de teléfonos u horarios respetan las oficinas de la sede y verificación elegidas; no se usan datos de una oficina descartada para producir una coincidencia.

## Cómo llegan los cambios de otros integrantes

La web consulta las capas públicas de MapDir cada **30 segundos** mientras está visible y conectada. También consulta al volver a la ventana, recuperar conexión o regresar del administrador. **Actualizar datos** permite consultar inmediatamente. No requiere activar una publicación Realtime ni cambiar el esquema SQL.

Se incorporan oficinas nuevas, cambios de coordenadas y atributos, y eliminaciones. Tanto mapa como directorio reciben la misma información actualizada. Se conserva la sede elegida, los filtros y el encuadre del mapa cuando no cambió la geometría seleccionada. Una ficha abierta recibe los atributos vigentes y desaparece si se elimina su elemento. Si una carrera seleccionada obtiene su primera oficina, su ficha ofrece el enlace al punto nuevo.

La actualización se pausa al administrar para no sustituir borradores abiertos. Al guardar desde administración, el refresco inmediato existente sigue activo. El control de concurrencia de Supabase sigue evitando sobrescrituras de registros modificados por otro integrante.

Si una consulta falla o supera 20 segundos, se conserva la última lectura válida y se muestra el fallo; no se borra el mapa ni se cambia silenciosamente a una copia antigua. Las respuestas canceladas o vencidas se descartan. La copia sin conexión se identifica expresamente como lectura local; necesita conexión para recibir cambios.

## Fallos corregidos

- Solo había consulta inicial; faltaba recibir modificaciones de otros visitantes sin recargar la página.
- React Leaflet conserva `data` de GeoJSON al montar: cambiar el estado de datos no bastaba para renovar los marcadores. Ahora se renueva la capa cuando cambian sus elementos visibles, incluyendo puntos movidos y eliminados.
- Las fichas conservaban el objeto seleccionado anteriormente; ahora consultan el elemento vigente.
- Se conservan las referencias de geometrías y registros intactos para evitar volver a encuadrar la sede en cada consulta.
- El filtro de verificación podía coincidir con datos de una oficina no verificada que luego no se mostraba.
- El directorio podía tratar cualquier ambiente de una carrera como oficina de dirección.
- El editor avanzado podía conservar una fecha de verificación anterior después de mover el punto; ahora debe verificarse nuevamente.

## Datos reales y comprobación

La consulta anónima a MapDir durante esta revisión devolvió **cero oficinas**. Esto describe esa consulta; el número puede cambiar cuando el equipo registre ubicaciones. No se añadieron puntos ficticios a la base compartida.

Los casos positivos de altas, movimientos y bajas se comprueban con respuestas HTTP controladas, sin escribir en MapDir. Se comprueban también filtros combinados, conservación del encuadre, ficha actualizada, conservación de filtros del directorio, fallo de red, tiempo límite, respuesta tardía, vista móvil y pausa del refresco durante un borrador de administración.

Los recorridos de sincronización esperan el intervalo real de 30 segundos y el plazo de 20 segundos para comprobar tanto la actualización periódica como la recuperación después de una consulta vencida.

Las comprobaciones y el despliegue final se registran en `verificacion-consulta-publica.json`. El levantamiento de coordenadas reales y la prueba del GPS/brújula en el teléfono siguen siendo tareas de campo.

Versión publicada: https://e4b60b4d.sig-uagrm-grupo10.pages.dev/. Enlace habitual: https://sig-uagrm-grupo10.pages.dev/. La interfaz muestra **Versión 0.5.0**; una instalación anterior ofrece aplicar la actualización después de guardar los cambios pendientes.
