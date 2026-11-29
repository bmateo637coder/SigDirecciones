# Registro de oficinas GPS y filtros públicos — 29/11/2026

## Registrar cada dirección de carrera

1. Abre https://sig-uagrm-grupo10.pages.dev/, entra a **Administrar** e inicia sesión con tu cuenta del equipo.
2. En **Ubicaciones GPS**, elige la facultad y pulsa **Registrar ubicación GPS** en la tarjeta de la carrera. Se propone el nombre y se genera automáticamente un código de oficina sin duplicados.
3. Elige la sede correcta. Opcionalmente asigna el edificio y el piso (planta baja = 0). El selector de edificios solo ofrece los de esa sede.
4. Introduce **latitud** y **longitud** WGS84 en grados decimales, conservando sus signos. Se admite coma o punto decimal. No uses metros UTM. También puedes pulsar el mapa o **Usar mi GPS para esta oficina** cuando estés físicamente allí. El mapa comienza sin punto y el GPS no guarda automáticamente.
5. Revisa visualmente el punto y su precisión si usaste GPS. Completa referencia, teléfono y horario cuando los conozcas. Marca **verifiqué esta oficina en campo hoy** únicamente si lo hiciste; nunca se marca por defecto.
6. Pulsa **Guardar ubicación**. La ubicación debe estar dentro del polígono de sede; si asignas un edificio, Supabase también comprueba la distancia máxima de 10 m y el piso. Un error conserva el borrador para corregirlo. Si ya existe una oficina, el mismo formulario permite editarla.
7. El mapa y el directorio se actualizan automáticamente. La oficina aparecerá vinculada a su carrera con botón **Ver en el mapa**. El nombre, responsable y carrera permanecen en `unidad`; las coordenadas se guardan en `ambiente`, sin cambiar el modelo común.

Una carrera puede tener varias oficinas reales. Pulsa **Añadir otra oficina de esta carrera** para generar otro código y seleccionar otro punto; no se reutiliza una coordenada automáticamente. Las referencias de módulos y localidades siguen siendo texto. No pueden guardarse oficinas provinciales fuera de las tres sedes disponibles: se necesitaría primero el polígono oficial de la nueva sede.

La revisión de la interfaz de la versión 0.4.0 y su recorrido actualizado están en [correccion-interfaz-gps.md](correccion-interfaz-gps.md). Las cifras y el despliegue del apartado final corresponden a la entrega anterior, versión 0.3.0.

## Buscar con filtros públicos

En **Directorio** se combinan al instante:

- Texto de carrera, código, responsable, correo, descripción, referencia documental y datos de las oficinas (referencia, teléfono y horario).
- Facultad.
- Sede que tenga una oficina GPS registrada.
- Estado: todas, con GPS, pendiente de GPS o verificada en campo.
- Disponibilidad de correo electrónico válido.

El contador y las tarjetas cambian con los filtros. **Limpiar filtros** restaura el listado completo. Elegir «Pendiente de GPS» limpia la sede para evitar una combinación imposible: una referencia documental no atribuye una sede ni crea coordenadas. Si una carrera tiene oficinas en varias sedes, sus botones de mapa se limitan a la sede o verificación filtrada.

## Revisión de errores y validación

Se añadió el registro de la primera oficina, que antes solo podía incorporarse por ETL. Se rechazan coordenadas vacías/no finitas/fuera de rango, puntos externos o en huecos del polígono, códigos duplicados, carreras ajenas al Grupo 10, edificios de otra sede y pisos no enteros. No se permite reenviar el formulario después de una creación correcta. Los errores de servidor conservan el borrador. Cambiar carrera o sede descarta el punto para impedir atribuir la ubicación de una carrera a otra; una respuesta GPS cancelada se ignora.

En la edición existente también se exige que el punto permanezca en una sede y se envía su ID explícito. Antes se enviaba sede nula para derivarla, lo que podía permitir que una oficina sin edificio quedara fuera de todas las sedes. Se corrigió además el nombre accesible del selector de carrera y se adaptó la cuadrícula de filtros a pantallas móviles.

Las pruebas del visor ahora fuerzan sus variables de copia local desde Playwright y no reutilizan servidores existentes: tener MapDir configurado en `.env` no puede cambiar la prueba local a remota. En Windows PowerShell, asignar una cadena vacía a una variable de entorno podía quitarla y dejar que Vite recuperara la configuración de `.env`; por eso el aislamiento se realiza desde el proceso de pruebas. Ejecutar las suites en serie y dejar libre el puerto 5173 antes de la suite del visor.

Los scripts de base y las migraciones existentes no se volvieron a aplicar. La comprobación de Supabase ejecuta un INSERT con rol `authenticated` y un movimiento externo rechazado dentro de una transacción revertida: no deja una oficina ficticia. Evidencia: [verificacion-registro-gps.json](verificacion-registro-gps.json).

Las pruebas de navegador controladas comprueban entrada manual/GPS, rechazo fuera de sede, conservación del borrador ante un error de servidor, creación única y aparición del botón de mapa en el directorio; ningún fixture se envía a la cuenta real. También comprueban combinaciones de filtros, cero resultados, referencias textuales, limpieza y ancho de pantalla móvil.

Las ubicaciones reales y la precisión de GPS/brújula en el teléfono del grupo siguen requiriendo comprobación de campo.

## Publicación

Enlace estable: https://sig-uagrm-grupo10.pages.dev/. Despliegue de esta actualización: https://02176fdc.sig-uagrm-grupo10.pages.dev/. Si una instalación PWA conserva la versión previa, aceptar el aviso de actualización y volver a abrirla.

Pasaron 56 pruebas de datos, lint, TypeScript, los 13 recorridos del visor y los tres de administración controlada. Se repitió además el recorrido de registro después de corregir los mensajes y la cancelación de GPS. Los 40 originales conservaron sus SHA-256. Las pruebas con fixtures se ejecutan sin escribir en la cuenta real.

Después de publicar pasaron los dos recorridos HTTPS, incluidos filtros combinados y móvil sin conexión. Con la cuenta real se verificaron Auth/RLS, guardado autorizado, fotos con limpieza, acceso al formulario nuevo y rechazo de coordenadas externas antes de enviar una solicitud de creación. El último caso no guarda ninguna oficina de prueba. La evidencia consolidada está en [verificacion-registro-gps.json](verificacion-registro-gps.json).
