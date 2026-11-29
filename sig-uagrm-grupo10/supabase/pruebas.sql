-- SOLO en una base de prueba con migraciones y seed, sin datos reales.
-- Todos los puntos son SINTÉTICOS; la transacción termina con ROLLBACK.
begin;
set local search_path=public,extensions,pg_catalog;
do $$ begin
 if exists(select 1 from public.ambiente) or exists(select 1 from public.via) or exists(select 1 from public.edificio) then
   raise exception 'Ejecute las pruebas en una base vacía de datos reales. No se mezclará el escenario sintético.';
 end if;
end $$;
create temporary table resultados(nombre text primary key);
create function pg_temp.afirmar(condicion boolean,nombre text) returns void language plpgsql as $$
begin
 if condicion is not true then raise exception 'FALLÓ: %',nombre; end if;
 insert into pg_temp.resultados values(nombre); raise notice 'OK: %',nombre;
end $$;
create function pg_temp.debe_fallar(sentencia text,mensaje text,nombre text) returns void language plpgsql as $$
declare fallo boolean:=false;
begin
 begin execute sentencia;
 exception when others then
   if mensaje is not null and strpos(sqlerrm,mensaje)=0 then raise exception 'FALLÓ %: error inesperado: %',nombre,sqlerrm; end if;
   fallo:=true;
 end;
 perform pg_temp.afirmar(fallo,nombre);
end $$;
create function pg_temp.p(x double precision,y double precision) returns geometry language sql immutable
set search_path=pg_catalog,public,extensions as $$
 select st_transform(st_translate(st_transform(st_setsrid(st_makepoint(-63.196,-17.776),4326),32720),x,y),4326);
$$;
create function pg_temp.caja(x double precision,y double precision,lado double precision) returns geometry language sql immutable
set search_path=pg_catalog,public,extensions as $$
 select st_multi(st_transform(st_envelope(st_collect(
 st_translate(st_transform(pg_temp.p(x,y),32720),-lado/2,-lado/2),
 st_translate(st_transform(pg_temp.p(x,y),32720),lado/2,lado/2))),4326));
$$;

select pg_temp.afirmar((select count(*)=22 from public.grupo),'22 grupos y seed repetible');
select pg_temp.afirmar((select count(*)=18 from public.tipo_ambiente),'Catálogo de ambientes completo');
select pg_temp.afirmar((select count(*)=40 from public.v_leyenda),'Leyenda con los cuatro catálogos');
select pg_temp.afirmar(not exists(select 1 from information_schema.columns where table_schema='public' and table_name='unidad' and column_name in ('geom','verificado_en')),'Unidad conserva el esquema sin geometría');

insert into public.sede(codigo,nombre,tipo,geom,grupo_id) values
 ('PRUEBA-CU','Sede sintética','campus',pg_temp.caja(0,0,1200),10),
 ('PRUEBA-OTRA','Otra sede sintética','campus',pg_temp.caja(2000,0,300),10);
insert into public.edificio(codigo,nombre,sede_id,pisos,ascensor,geom,grupo_id)
 select 'PRUEBA-E1','Edificio sintético',id,2,false,pg_temp.caja(0,0,40),10 from public.sede where codigo='PRUEBA-CU';
insert into public.unidad(codigo,nombre,tipo,grupo_id) values('PRUEBA','Facultad sintética','facultad',9);
insert into public.unidad(codigo,nombre,sigla,tipo,padre_id,responsable,grupo_id)
 select 'PRUEBA-SIS','Ingeniería en Sistemas de Prueba','SIS','carrera',id,'Responsable de prueba',10 from public.unidad where codigo='PRUEBA';
insert into public.unidad(codigo,nombre,tipo,padre_id,grupo_id)
 select 'PRUEBA-SINPUNTO','Carrera sin oficina levantada','carrera',id,10 from public.unidad where codigo='PRUEBA';
insert into public.ambiente(codigo,nombre,tipo_ambiente_id,unidad_id,edificio_id,piso,geom,grupo_id)
 select 'PRUEBA-E1-DIRSIS','Dirección de Sistemas de Prueba',t.id,u.id,e.id,0,pg_temp.p(0,0),10
 from public.tipo_ambiente t,public.unidad u,public.edificio e
 where t.codigo='OFICINA' and u.codigo='PRUEBA-SIS' and e.codigo='PRUEBA-E1';

select pg_temp.afirmar((select a.sede_id=e.sede_id from public.ambiente a join public.edificio e on e.id=a.edificio_id where a.codigo='PRUEBA-E1-DIRSIS'),'Sede automática desde edificio');
select pg_temp.afirmar((select st_covers(geom,centro) and area_m2 between 1590 and 1610 from public.edificio where codigo='PRUEBA-E1'),'Centro interior y área geográfica en metros');
select pg_temp.afirmar((select llegada_sin_escaleras from public.v_ambiente where codigo='PRUEBA-E1-DIRSIS'),'Acceso en planta baja');
update public.ambiente set piso=1 where codigo='PRUEBA-E1-DIRSIS';
select pg_temp.afirmar((select llegada_sin_escaleras=false from public.v_ambiente where codigo='PRUEBA-E1-DIRSIS'),'Piso superior sin ascensor');
select pg_temp.debe_fallar($q$update public.ambiente set piso=2 where codigo='PRUEBA-E1-DIRSIS'$q$,'Piso 2 inválido','Rechazo de piso inexistente');
select pg_temp.debe_fallar($q$update public.ambiente set geom=pg_temp.p(35,0) where codigo='PRUEBA-E1-DIRSIS'$q$,'tolerancia máxima es 10 m','Rechazo de punto aproximadamente 15 m fuera');
update public.ambiente set geom=pg_temp.p(28,0),piso=0 where codigo='PRUEBA-E1-DIRSIS';
select pg_temp.afirmar((select distancia_m between 7 and 9 from public.v_ambiente_fuera_de_edificio where codigo='PRUEBA-E1-DIRSIS'),'Punto a 8 m aceptado y visible en control de calidad');
select pg_temp.debe_fallar($q$update public.ambiente set sede_id=(select id from public.sede where codigo='PRUEBA-OTRA') where codigo='PRUEBA-E1-DIRSIS'$q$,'no coincide','Rechazo de sede que contradice edificio');
select pg_temp.debe_fallar($q$update public.edificio set geom=pg_temp.caja(100,0,40) where codigo='PRUEBA-E1'$q$,'más de 10 m','Edificio no se mueve dejando oficinas fuera');
select pg_temp.debe_fallar($q$insert into public.unidad(codigo,nombre,tipo,grupo_id) values('código inválido','Prueba','direccion',10)$q$,'check constraint','Rechazo de código de datos inválido');
select pg_temp.debe_fallar($q$update public.unidad set padre_id=id where codigo='PRUEBA'$q$,'ciclos','Rechazo de jerarquía cíclica');
select pg_temp.debe_fallar($q$update public.tipo_ambiente set color='#FFFFFF' where codigo='OFICINA'; set constraints all immediate$q$,'mismo color','Categoría no admite colores contradictorios');
set constraints all immediate;
update public.ambiente set geom=pg_temp.p(0,0) where codigo='PRUEBA-E1-DIRSIS';
select pg_temp.afirmar((select count(*)>0 from public.buscar('ingenieria')),'Búsqueda sin tildes');
select pg_temp.afirmar((select lon is null and lat is null from public.buscar('PRUEBA-SINPUNTO') limit 1),'Carrera sin ambiente no obtiene coordenada inventada');
select pg_temp.afirmar((select count(*)=0 from public.buscar('')),'Búsqueda vacía sin resultados masivos');

insert into public.area(codigo,tipo_area_id,geom,grupo_id)
 select 'PRUEBA-JARDIN',id,pg_temp.caja(100,100,20),10 from public.tipo_area where codigo='JARDIN';
select pg_temp.afirmar((select sede_id is not null and area_m2 between 395 and 405 from public.area where codigo='PRUEBA-JARDIN'),'Sede y superficie automáticas de área');
select pg_temp.debe_fallar($q$update public.area set geom=st_multi(st_geomfromtext('POLYGON((0 0,1 1,1 0,0 1,0 0))',4326)) where codigo='PRUEBA-JARDIN'$q$,null,'Rechazo de polígono inválido');
insert into public.punto_interes(codigo,tipo_punto_id,geom,grupo_id)
 select 'PRUEBA-EXT1',id,pg_temp.p(50,3),10 from public.tipo_punto where codigo='EXTINTOR';
insert into public.punto_interes(codigo,tipo_punto_id,geom,grupo_id)
 select 'PRUEBA-ENT1',id,pg_temp.p(0,0),10 from public.tipo_punto where codigo='ENTRADA';
insert into public.ambiente(codigo,nombre,tipo_ambiente_id,geom,grupo_id)
 select 'PRUEBA-CONSULTORIO','Consultorio sintético',id,pg_temp.p(80,5),10 from public.tipo_ambiente where codigo='CONSULTORIO';
insert into public.via(codigo,tipo_via_id,geom,accesible,grupo_id)
 select 'PRUEBA-V1',id,st_makeline(array[pg_temp.p(0,0),pg_temp.p(50,0)]),true,10 from public.tipo_via where codigo='SENDERO';
-- La segunda línea se guarda invertida: la ruta debe orientarla correctamente.
insert into public.via(codigo,tipo_via_id,geom,accesible,grupo_id)
 select 'PRUEBA-V2',id,st_makeline(array[pg_temp.p(100,0),pg_temp.p(50,0)]),false,10 from public.tipo_via where codigo='SENDERO';
insert into public.via(codigo,tipo_via_id,geom,accesible,grupo_id)
 select 'PRUEBA-V3',id,st_makeline(array[pg_temp.p(0,0),pg_temp.p(0,50),pg_temp.p(100,50),pg_temp.p(100,0)]),true,10 from public.tipo_via where codigo='SENDERO';
select pg_temp.afirmar((select count(*)=3 from public.via_nodo),'Red construida con tres nodos sin duplicados');
select pg_temp.afirmar((select count(*)=0 from public.v_entrada_sin_via),'Entrada conectada a sendero');
select pg_temp.afirmar((select longitud_m between 99 and 101 from public.ruta(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),st_x(pg_temp.p(100,0)),st_y(pg_temp.p(100,0)),false,10)),'Dijkstra usa recorrido corto y orienta aristas invertidas');
select pg_temp.afirmar((select longitud_m between 199 and 201 from public.ruta(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),st_x(pg_temp.p(100,0)),st_y(pg_temp.p(100,0)),true,10)),'Ruta accesible evita gradas y sigue la geometría curva');
update public.via set accesible=null where codigo='PRUEBA-V3';
select pg_temp.debe_fallar($q$select * from public.ruta(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),st_x(pg_temp.p(100,0)),st_y(pg_temp.p(100,0)),true,10)$q$,'No hay una ruta accesible','Accesibilidad desconocida no se convierte en tramo apto ni conector alternativo');
update public.via set accesible=true where codigo='PRUEBA-V3';
update public.via set origen=destino where codigo='PRUEBA-V1';
select pg_temp.afirmar((select st_equals(n.geom,st_startpoint(v.geom)) from public.via v join public.via_nodo n on n.id=v.origen where v.codigo='PRUEBA-V1'),'No se permite alterar manualmente el nodo derivado');
select pg_temp.afirmar((select tiempo_segundos between 82 and 85 from public.ruta(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),st_x(pg_temp.p(100,0)),st_y(pg_temp.p(100,0)))),'Tiempo calculado a 1.2 m/s');
select pg_temp.afirmar((select jsonb_array_length(puntos_interes)=2 from public.ruta(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),st_x(pg_temp.p(100,0)),st_y(pg_temp.p(100,0)),false,10)),'Ruta devuelve extintor y centro de atención cercanos');
select pg_temp.afirmar((select count(*)>0 from public.cercanos_en_direccion(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),90,30,100) where codigo='PRUEBA-EXT1'),'Cono de visión incluye elemento hacia el este');
select pg_temp.afirmar((select count(*)=0 from public.cercanos_en_direccion(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),270,30,100) where codigo='PRUEBA-EXT1'),'Cono excluye elemento detrás del celular');
select pg_temp.afirmar((select count(*)>0 from public.cercanos_en_direccion(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),null,30,100) where codigo='PRUEBA-EXT1'),'Sin brújula devuelve cercanos por radio');
select pg_temp.debe_fallar($q$select * from public.ruta(999,0,0,0)$q$,'inválidos','Ruta rechaza coordenadas inválidas');
insert into public.via(codigo,tipo_via_id,geom,accesible,grupo_id)
 select 'PRUEBA-V4',id,st_makeline(array[pg_temp.p(300,0),pg_temp.p(350,0)]),true,10 from public.tipo_via where codigo='SENDERO';
select pg_temp.afirmar((select count(*)=1 from public.v_via_desconectada where codigo='PRUEBA-V4'),'Control identifica componente secundario de una sede');
select pg_temp.debe_fallar($q$select * from public.ruta(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),st_x(pg_temp.p(350,0)),st_y(pg_temp.p(350,0)))$q$,'No hay una ruta','Ruta informa falta de conectividad');
select pg_temp.debe_fallar($q$select * from public.ruta(0,0,0,0)$q$,'No hay red disponible','No inventa conectores kilométricos');
delete from public.via where codigo='PRUEBA-V4';
select pg_temp.afirmar((select count(*)=3 from public.via_nodo),'Eliminar vía elimina nodos huérfanos');

insert into public.foto(ambiente_id,ruta,tipo,principal,grupo_id)
 select id,'DIRCAR/PRUEBA-E1-DIRSIS/puerta.jpg','puerta',true,10 from public.ambiente where codigo='PRUEBA-E1-DIRSIS';
select pg_temp.debe_fallar($q$insert into public.foto(ambiente_id,ruta,tipo,principal,grupo_id) select id,'DIRCAR/PRUEBA-E1-DIRSIS/otra.jpg','puerta',true,10 from public.ambiente where codigo='PRUEBA-E1-DIRSIS'$q$,'unique constraint','Una sola foto principal por elemento');
select pg_temp.debe_fallar($q$insert into public.foto(ambiente_id,edificio_id,ruta,tipo,grupo_id) select a.id,e.id,'DIRCAR/PRUEBA-E1-DIRSIS/mal.jpg','puerta',10 from public.ambiente a,public.edificio e where a.codigo='PRUEBA-E1-DIRSIS' and e.codigo='PRUEBA-E1'$q$,'check constraint','Foto exige exactamente un dueño');
select pg_temp.debe_fallar($q$insert into public.foto(ambiente_id,ruta,tipo,grupo_id) select id,'OTRO/PRUEBA-E1-DIRSIS/mal.jpg','puerta',10 from public.ambiente where codigo='PRUEBA-E1-DIRSIS'$q$,'ruta de la foto','Ruta de foto debe corresponder al grupo');

-- Pruebas de acceso con roles reales de PostgreSQL, no simulación de frontend.
do $$ begin
 execute format('grant usage on schema %I to anon,authenticated',
   (select nspname from pg_namespace where oid=pg_my_temp_schema()));
end $$;
grant select,insert on pg_temp.resultados to anon,authenticated;
set local role anon;
select pg_temp.afirmar((select count(*)=22 from public.grupo),'Anónimo puede leer');
select pg_temp.afirmar((select count(*)>0 from public.buscar('ingenieria')),'RPC pública respeta permisos de lectura');
select pg_temp.debe_fallar($q$update public.unidad set nombre='Cambio no autorizado' where codigo='PRUEBA-SIS'$q$,'permission denied','Anónimo no puede editar');
select pg_temp.debe_fallar($q$select public.armar_red()$q$,'permission denied','Anónimo no puede reconstruir red');
select pg_temp.debe_fallar($q$insert into storage.objects(bucket_id,name) values('fotos','DIRCAR/PRUEBA-E1-DIRSIS/sin-sesion.jpg')$q$,'row-level security','Storage rechaza subida anónima');
reset role;
set local role authenticated;
select pg_temp.afirmar(public.ruta_foto_permitida('DIRCAR/PRUEBA-E1-DIRSIS/foto.jpg'),'Storage permite ruta de elemento del grupo');
select pg_temp.afirmar(not public.ruta_foto_permitida('DIRCAR/NO-EXISTE/foto.jpg'),'Storage rechaza elemento inexistente');
insert into storage.objects(bucket_id,name) values('fotos','DIRCAR/PRUEBA-E1-DIRSIS/prueba.jpg');
select pg_temp.afirmar((select count(*)=1 from storage.objects),'Equipo puede subir foto con ruta válida');
select pg_temp.debe_fallar($q$insert into storage.objects(bucket_id,name) values('fotos','OTRO/PRUEBA-E1-DIRSIS/prueba.jpg')$q$,'row-level security','Storage impide escribir carpeta de otro grupo');
update public.unidad set responsable='Responsable editado de prueba' where codigo='PRUEBA-SIS';
select pg_temp.afirmar((select responsable='Responsable editado de prueba' from public.unidad where codigo='PRUEBA-SIS'),'Equipo puede editar su unidad');
update public.unidad set nombre='No permitido' where codigo='PRUEBA';
select pg_temp.afirmar((select nombre='Facultad sintética' from public.unidad where codigo='PRUEBA'),'Equipo no modifica unidad de grupo 9');
select pg_temp.debe_fallar($q$update public.unidad set grupo_id=9 where codigo='PRUEBA-SIS'$q$,'row-level security','Equipo no puede reasignar autoría a otro grupo');
insert into public.via(codigo,tipo_via_id,geom,accesible,grupo_id)
 select 'PRUEBA-V-AUTH',id,st_makeline(pg_temp.p(100,0),pg_temp.p(110,0)),true,10 from public.tipo_via where codigo='SENDERO';
select pg_temp.afirmar((select count(*)=4 from public.via_nodo),'Escritura autenticada reconstruye nodos mediante trigger interno');
delete from public.via where codigo='PRUEBA-V-AUTH';
select pg_temp.afirmar((select count(*)=3 from public.via_nodo),'Borrado autenticado mantiene la red sin nodos huérfanos');
update public.unidad set creado_en='2000-01-01',actualizado_en='2000-01-01' where codigo='PRUEBA-SIS';
select pg_temp.afirmar((select creado_en>'2020-01-01' and actualizado_en>creado_en from public.unidad where codigo='PRUEBA-SIS'),'Auditoría preserva creación y actualiza fecha sin admitir valores falsos');
select pg_temp.afirmar((select longitud_m between 99 and 101 from public.ruta(st_x(pg_temp.p(0,0)),st_y(pg_temp.p(0,0)),st_x(pg_temp.p(100,0)),st_y(pg_temp.p(100,0)))),'RPC de ruta funciona con permisos de cliente autenticado');
reset role;
select pg_temp.afirmar(not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity),'RLS activo en todas las tablas del modelo');
select pg_temp.afirmar(not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='v' and not coalesce(c.reloptions @> array['security_invoker=true'],false)),'Vistas no eluden RLS');
select count(*) as pruebas_correctas from pg_temp.resultados;
rollback;
