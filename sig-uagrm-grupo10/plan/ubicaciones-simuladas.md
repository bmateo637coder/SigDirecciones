# Puntos de prueba autorizados — 3/12/2026

El usuario autorizó inventar ubicaciones para una demostración, dentro de edificios de la facultad correspondiente. Esta autorización sustituye la prohibición de datos inventados únicamente para esta capa explícitamente simulada; las oficinas reales y su verificación se conservan.

Se añadieron seis puntos ficticios a la capa pública de referencias:

| Carreras | Edificio de la facultad usado para la simulación |
| --- | --- |
| FP-AGM, FP-ELN | M202, edificio de Politécnica |
| FCA-BIO, FCA-CAMB | VALLECITO-E015, Facultad de Ciencias Agrícolas |
| FCA-AGR, FCA-FOR | VALLECITO-E016, Facultad de Ciencias Agrícolas |

La asignación de cada carrera a ese edificio y el punto interior son inventados. **M202 no se presenta como M219**: se conserva la referencia documental original en el directorio. Las fuentes de facultad identifican la institución, no validan el dato simulado.

`scripts/generar_oficinas_simuladas.py` consulta edificios, sedes, carreras y oficinas mediante una transacción de solo lectura en MapDir. Genera puntos distintos estrictamente dentro del polígono del edificio, excluye patios y huecos y comprueba que estén dentro de la sede. Rechaza edificios inválidos y omite carreras que ya tengan un registro del equipo. Es reproducible y no acumula duplicados. Si se regeneran las referencias documentales con el script anterior, ejecutar después este generador para recuperar la capa simulada.

Los puntos llevan `dato_simulado=true`, `referencia_aproximada=true` y `verificado_en=null`. La ficha, el directorio, el tooltip y el contador distinguen las simulaciones. No tienen indicaciones para llegar a una oficina real. No se insertan en MapDir ni alteran las 34 oficinas del usuario. Si se registra una ubicación real para una carrera, su punto ficticio desaparece automáticamente del visor.

Quedan 50 carreras sin punto: cuatro de Hábitat y 46 provinciales. Las capas actuales no contienen edificios identificados de esas facultades y sedes. No se inventaron edificios ni se asignaron carreras a una facultad distinta para completar el inventario. La [investigación anterior](investigacion-oficinas-pendientes.md) documenta esas limitaciones.

Entrega: 34 oficinas reales, ocho referencias documentales aproximadas y seis puntos simulados. El contador muestra únicamente los puntos de la sede, filtros y área visible correspondientes.

## Comprobación y publicación

Versión 0.8.1 publicada en https://sig-uagrm-grupo10.pages.dev/; despliegue final https://6587a89d.sig-uagrm-grupo10.pages.dev/, código `7fa275c7599a0ab353080ba03ac0ee871701f91a`.

Pasaron 97 pruebas unitarias, lint, TypeScript y la compilación/validación del paquete. Se contrastaron los seis puntos contra sus polígonos: todos distintos, estrictamente interiores y sin fecha de verificación. La generación usa una transacción de solo lectura.

La comprobación HTTPS con Chromium abrió Agrimensura y Biología desde el directorio y verificó sus fichas simuladas, ausencia de ruta exacta y conteo de simulaciones. Los otros dos recorridos públicos de Pages pasaron también. La primera ejecución de la prueba nueva detectó un contador inicial obsoleto al volver del directorio; se corrigió suscribiéndolo antes del encuadre y conservando el centro al redimensionar. La repetición del recorrido pasó en la publicación final. Captura privada: `salidas/web/ubicaciones-simuladas-publicadas.png`.
