begin;
-- PROPUESTA LOCAL: el modelo no entrega las 22 siglas oficiales.
-- RECT2, DTIC y BIBLIO aparecen como ejemplos del modelo. DIRCAR lo propone el prompt.
-- G01...G22 son identificadores provisionales explícitos, no acuerdos con otros grupos.
insert into public.grupo(id,codigo,tema) values
 (1,'G01','OFICINAS ADMINISTRATIVAS DEL RECTORADO (1)'),
 (2,'RECT2','OFICINAS ADMINISTRATIVAS DEL RECTORADO (2)'),
 (3,'G03','OFICINAS ADMINISTRATIVAS DEL RECTORADO (3)'),
 (4,'G04','OFICINAS ADMINISTRATIVAS DEL VICERECTORADO (1)'),
 (5,'G05','OFICINAS ADMINISTRATIVAS DEL VICERECTORADO (2)'),
 (6,'G06','ORGANOS ESPECIALES: CORTE ELECTORAL, DEFENSORIA UNIVERSITARIA, GUARDERIA, CANAL 11, ETC'),
 (7,'G07','FEDERACION UNIVERSITARIA DE PROFESORES Y ASOCIACIONES DE DOCENTES FACULTATIVOS'),
 (8,'G08','ESCUELAS DE POSTGRADO'),
 (9,'G09','FACULTADES: DECANATURA Y VICEDECANATURAS'),
 (10,'DIRCAR','DIRECCIONES DE CARRERA'),
 (11,'G11','OFICINAS DE ACREDITACIONES'),
 (12,'G12','OFICINAS DE EXTENSION E INVESTIGACION DE LAS FACULTADES Y LA UAGRM'),
 (13,'DTIC','DTIC, CPD FACULTATIVOS'),
 (14,'G14','LABORATORIOS'),
 (15,'BIBLIO','BIBLIOTECAS'),
 (16,'G16','CENTROS INTERNOS'),
 (17,'G17','QUIOSCOS Y FOTOCOPIADORAS'),
 (18,'G18','CAMPOS DEPORTIVOS'),
 (19,'G19','LUGARES DE COMIDA, COMEDORES'),
 (20,'G20','PARQUEOS, SANITARIOS'),
 (21,'G21','MUESTRA DE INFORMACION ALFANUMERICA APUNTANDO EL CELULAR'),
 (22,'G22','RECORRIDO DESDE UN PUNTO DE INICIO HASTA UN PUNTO FINAL')
on conflict(id) do update set tema=excluded.tema;
-- No se sobreescribe un código de grupo que ya fue confirmado en una base existente.

insert into public.tipo_ambiente(codigo,nombre,categoria,color,icono,orden) values
 ('OFICINA','Oficina','administrativo','#1F6FEB','briefcase',10),
 ('SECRETARIA','Secretaría','administrativo','#1F6FEB','clipboard',11),
 ('CAJA','Caja','administrativo','#1F6FEB','wallet',12),
 ('AULA','Aula','academico','#8250DF','school',20),
 ('LABORATORIO','Laboratorio','academico','#8250DF','flask',21),
 ('BIBLIOTECA','Biblioteca','academico','#8250DF','book-open',22),
 ('AUDITORIO','Auditorio','academico','#8250DF','presentation',23),
 ('INVESTIGACION','Investigación','investigacion_extension','#CF222E','microscope',30),
 ('EXTENSION','Extensión','investigacion_extension','#CF222E','users',31),
 ('CENTRO_INTERNO','Centro interno','investigacion_extension','#CF222E','building',32),
 ('CPD','Centro de procesamiento de datos','tecnologia','#2DA44E','server',40),
 ('SALA_COMPUTO','Sala de cómputo','tecnologia','#2DA44E','monitor',41),
 ('KIOSCO','Kiosco','servicios','#BC4C00','store',50),
 ('FOTOCOPIADORA','Fotocopiadora','servicios','#BC4C00','printer',51),
 ('COMEDOR','Comedor','servicios','#BC4C00','utensils',52),
 ('GUARDERIA','Guardería','servicios','#BC4C00','baby',53),
 ('CONSULTORIO','Consultorio','salud_seguridad','#DB2777','heart-pulse',60),
 ('ENFERMERIA','Enfermería','salud_seguridad','#DB2777','cross',61)
on conflict(codigo) do update set nombre=excluded.nombre,categoria=excluded.categoria,color=excluded.color,icono=excluded.icono,orden=excluded.orden;

insert into public.tipo_punto(codigo,nombre,categoria,color,icono,orden) values
 ('ENTRADA','Entrada','acceso','#24292F','door-open',10),
 ('RAMPA','Rampa','acceso','#24292F','accessibility',11),
 ('GRADAS','Gradas','acceso','#24292F','footprints',12),
 ('EXTINTOR','Extintor','seguridad','#D1242F','fire-extinguisher',20),
 ('BOTIQUIN','Botiquín','seguridad','#D1242F','briefcase-medical',21),
 ('SALIDA_EMERGENCIA','Salida de emergencia','seguridad','#D1242F','log-out',22),
 ('PUNTO_ENCUENTRO','Punto de encuentro','seguridad','#D1242F','users',23),
 ('SANITARIO','Sanitario','servicios_basicos','#0969DA','bath',30),
 ('BEBEDERO','Bebedero','servicios_basicos','#0969DA','droplets',31)
on conflict(codigo) do update set nombre=excluded.nombre,categoria=excluded.categoria,color=excluded.color,icono=excluded.icono,orden=excluded.orden;

insert into public.tipo_area(codigo,nombre,categoria,color,icono,orden) values
 ('CANCHA_FUTBOL','Cancha de fútbol','deportivo','#1A7F37','goal',10),
 ('CANCHA_MULTIPLE','Cancha múltiple','deportivo','#1A7F37','trophy',11),
 ('PISTA_ATLETISMO','Pista de atletismo','deportivo','#1A7F37','footprints',12),
 ('PISCINA','Piscina','deportivo','#1A7F37','waves',13),
 ('JARDIN','Jardín','area_verde','#82C91E','flower',20),
 ('AREA_VERDE','Área verde','area_verde','#82C91E','trees',21),
 ('PLAZA','Plaza','area_verde','#82C91E','tree-pine',22),
 ('PARQUEO','Parqueo','estacionamiento','#8C959F','parking-square',30)
on conflict(codigo) do update set nombre=excluded.nombre,categoria=excluded.categoria,color=excluded.color,icono=excluded.icono,orden=excluded.orden;

insert into public.tipo_via(codigo,nombre,categoria,color,icono,orden) values
 ('SENDERO','Sendero','peatonal','#A0522D','footprints',10),
 ('ACERA','Acera','peatonal','#A0522D','footprints',11),
 ('PASILLO_TECHADO','Pasillo techado','peatonal','#A0522D','umbrella',12),
 ('VIA_INTERNA','Vía interna','vehicular','#444C56','route',20),
 ('CALLE','Calle','vehicular','#444C56','route',21)
on conflict(codigo) do update set nombre=excluded.nombre,categoria=excluded.categoria,color=excluded.color,icono=excluded.icono,orden=excluded.orden;
commit;
