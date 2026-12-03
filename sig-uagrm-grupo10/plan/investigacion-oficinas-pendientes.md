# Investigación de las ubicaciones pendientes — 3/12/2026

La consulta de MapDir durante esta revisión devuelve 34 registros del Grupo 10, todos con fecha de verificación. Se compararon sus geometrías con la instantánea anterior: las 34 permanecen iguales. La conexión se abrió en modo de solo lectura; no se insertaron ni modificaron oficinas.

## Resultados contrastados

| Carrera o conjunto | Fuente primaria revisada | Resultado y límite |
| --- | --- | --- |
| Agrimensura, FP-AGM | [Página oficial de la carrera](https://www.uagrm.edu.bo/carreras/fp-cia) | El contacto publica Módulo 219, pero el mapa incrustado identifica **UAGRM Facultad Politécnica**, no la dirección de Agrimensura. Su marcador cae en el edificio de Politécnica; no demuestra que ese edificio sea el M219. No se trasladó la oficina a ese marcador. |
| Electrónica, FP-ELN | [Página oficial](https://www.uagrm.edu.bo/carreras/fp-ce), [guía académica 2019](https://files.uagrm.edu.bo/entidad/147/file/GUIA_ACADEMICA_DE_CARRERAS_2019.pdf#page=30) | La página actual no publica ubicación ni mapa. La guía histórica señala M219, segunda planta. Falta identificar la huella del M219 y confirmar que esa oficina siga allí. No confundir este programa de Politécnica con Electrónica de FCET. |
| Biología, FCA-BIO | [Página oficial](https://www.uagrm.edu.bo/carreras/fca-biologia) | Publica El Vallecito y un mapa de la **facultad**, sin identificar edificio u oficina de dirección. El marcador del lugar no está contenido en las huellas disponibles. |
| Forestal, FCA-FOR | [Página oficial](https://www.uagrm.edu.bo/carreras/fca-cif) | Dirección general km 8½ al norte, El Vallecito. Comparte el lugar de la facultad del mapa de Biología. No identifica una oficina interior. |
| Agronómica y Ciencias Ambientales | [Facultad de Ciencias Agrícolas](https://www.uagrm.edu.bo/facultades/fca) | Referencia a El Vallecito. Hay dos edificios con nombre de la facultad en las capas; la dirección general y el marcador no permiten elegir uno como oficina de cada carrera. |
| Arquitectura, Arte, Diseño Integral y Planificación del Territorio | [Facultad de Ciencias del Hábitat, Diseño y Arte](https://www.uagrm.edu.bo/facultades/fchda) | El mapa oficial referencia la facultad. Se encuentra fuera de las tres sedes actualmente delimitadas en el proyecto. No corresponde colocar estas cuatro carreras dentro de Ciudad Universitaria. Hace falta la delimitación del predio y de sus edificios y la identificación de las oficinas. |
| Carreras provinciales | Referencias documentales del inventario entregado; [catálogo oficial de facultades](https://www.uagrm.edu.bo/facultades) | 46 carreras pendientes corresponden a San Ignacio de Velasco, Yapacaní, Vallegrande, Camiri, San Julián o Montero. Un municipio o facultad no identifica el edificio de una oficina. No se geocodificaron centros de población ni se trasladaron a Ciudad Universitaria. |

## Mapa institucional

Se revisó el servicio [Localización Geográfica de la UAGRM](https://www.uagrm.edu.bo/udigital/localizacion) y su [capa pública de polígonos](https://www.uagrm.edu.bo/js/localizacion.js). Contiene polígonos de módulos de Ciudad Universitaria y algunos edificios del Campus. No incluye M219, oficinas individuales de las carreras pendientes, El Vallecito ni los predios provinciales.

El centro de encuadre de un mapa incrustado no equivale al marcador del lugar. Se consultó el marcador real del lugar de Politécnica y de Ciencias Agrícolas para el contraste, sin convertirlo en GPS de oficina. Tampoco un punto calculado dentro de una huella demuestra qué oficina ocupa ese espacio.

## Estado de la entrega

Siguen disponibles las **34 oficinas GPS confirmadas** y las **8 referencias aproximadas de módulos** de la entrega 0.8.0. Quedan 56 carreras sin edificio inequívocamente identificado. El detalle individual está en [auditoria-ubicaciones-final.json](auditoria-ubicaciones-final.json).

Esta investigación no permite añadir oficinas exactas con respaldo. Para resolver los casos urbanos faltan, concretamente, identificar el M219, los módulos de dirección en Vallecito y las oficinas del predio de Hábitat. Para las carreras provinciales faltan los planos o las ubicaciones de sus respectivos predios y oficinas. Un plano rotulado o una confirmación del módulo por la carrera permite avanzar sin necesitar inicialmente otra medición GPS. Las referencias de edificio que se deriven de ello deberán continuar etiquetadas como aproximadas hasta comprobar la oficina.

No se modificaron originales, respaldos, sedes, coordenadas del usuario ni el sitio publicado. No hubo migraciones ni seed. Esta revisión conserva explícitamente la distinción entre una ubicación comprobada y una referencia documental.
