# Administración GPS — versión 0.4.0

El formulario de ubicación estaba debajo del editor general. Elegir una facultad en ese editor no abría el registro GPS. La administración ahora abre directamente **Ubicaciones GPS**, con un recorrido específico por facultad y carrera.

## Cómo registrar una oficina

1. Entra a **Administrar** e inicia sesión.
2. En **Ubicaciones GPS**, elige **FICCT** u otra facultad.
3. Pulsa **Registrar ubicación GPS** en la tarjeta de la carrera. También puedes usar el selector **Carrera**.
4. Elige la sede. Escribe latitud y longitud WGS84, pulsa el mapa o usa **Usar mi GPS para esta oficina** estando físicamente allí.
5. Revisa el punto. El nombre se propone automáticamente; el código se genera sin duplicar oficinas. Los datos de edificio, piso y contacto son opcionales.
6. Pulsa **Guardar ubicación**. La confirmación aparece en pantalla y el mapa y el directorio se actualizan automáticamente.

Si ya existe una oficina, se abre para editarla en el mismo formulario. **Añadir otra oficina de esta carrera** crea una oficina adicional de forma explícita. Para corregir una recién guardada, pulsa **Editar esta ubicación**.

La información de responsables y carreras está en **Datos de carreras**; las fotos y el control de calidad tienen pestañas propias. Las facultades son información de consulta, mientras el Grupo 10 administra sus carreras y oficinas.

## Correcciones adicionales

- Guardar no desmonta la administración ni exige actualizar manualmente el mapa.
- Editar conserva el código propio y comprueba conflictos con otras oficinas. Mantiene el control de concurrencia existente.
- Se rechazan puntos fuera de la sede, coordenadas inválidas y lecturas GPS canceladas o vencidas. Un error conserva el borrador.
- Cambiar de carrera, facultad u oficina pide confirmar si hay cambios pendientes.
- El mapa nuevo muestra la extensión de la sede sin inventar un marcador; editar otros campos no vuelve a centrarlo.
- La interfaz muestra **Versión 0.4.0**, permite buscar actualizaciones y solicita aplicar la actualización antes de recargar, para no perder un formulario abierto.

Las coordenadas reales siguen pendientes de levantamiento. No se crearon oficinas ficticias en Supabase. Las pruebas de creación y edición usan respuestas controladas; la comprobación publicada con la cuenta real comprueba acceso y rechazo de coordenadas externas sin insertar una oficina.

La guía de [registro y filtros](registro-gps-y-filtros.md) complementa este recorrido. La evidencia de esta revisión se guarda en `verificacion-interfaz-gps.json` tras completar las verificaciones y la publicación.

## Enlaces

- Versión 0.4.0: https://8103bb8c.sig-uagrm-grupo10.pages.dev/.
- Enlace habitual actualizado: https://sig-uagrm-grupo10.pages.dev/.

El enlace de versión abre esta entrega con un origen nuevo. Si una instalación anterior conserva otra interfaz, comprobar la versión visible y aplicar la actualización disponible después de guardar los cambios.
