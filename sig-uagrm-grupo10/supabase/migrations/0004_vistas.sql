begin;
set local search_path=public,extensions,pg_catalog;
create view public.v_leyenda with(security_invoker=true) as
 select 'ambiente'::text capa,categoria,codigo tipo,nombre,color,icono,orden,descripcion from public.tipo_ambiente
 union all select 'punto_interes',categoria,codigo,nombre,color,icono,orden,descripcion from public.tipo_punto
 union all select 'area',categoria,codigo,nombre,color,icono,orden,descripcion from public.tipo_area
 union all select 'via',categoria,codigo,nombre,color,icono,orden,descripcion from public.tipo_via;

create view public.v_ambiente with(security_invoker=true) as
select a.*,t.codigo tipo,t.nombre tipo_nombre,t.categoria,t.color,t.icono,
  u.codigo unidad,u.nombre unidad_nombre,u.responsable,u.cargo_responsable,u.correo,u.web,
  e.codigo edificio,e.nombre edificio_nombre,s.codigo sede,s.nombre sede_nombre,
  case when a.piso=0 then true when e.ascensor is true then true
       when a.piso is not null and e.ascensor is false then false else null end llegada_sin_escaleras,
  st_asgeojson(a.geom)::jsonb geojson,st_x(a.geom) lon,st_y(a.geom) lat,
  coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'ruta',f.ruta,'tipo',f.tipo,'principal',f.principal,'descripcion',f.descripcion)
            order by f.principal desc,f.id) from public.foto f where f.ambiente_id=a.id),'[]'::jsonb) fotos
from public.ambiente a join public.tipo_ambiente t on t.id=a.tipo_ambiente_id
left join public.unidad u on u.id=a.unidad_id left join public.edificio e on e.id=a.edificio_id
left join public.sede s on s.id=a.sede_id;

create view public.v_punto_interes with(security_invoker=true) as
select p.*,t.codigo tipo,t.nombre tipo_nombre,t.categoria,t.color,t.icono,
  e.codigo edificio,e.nombre edificio_nombre,s.codigo sede,s.nombre sede_nombre,
  case when p.piso=0 then true when e.ascensor is true then true
       when p.piso is not null and e.ascensor is false then false else null end llegada_sin_escaleras,
  st_asgeojson(p.geom)::jsonb geojson,st_x(p.geom) lon,st_y(p.geom) lat,
  coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'ruta',f.ruta,'tipo',f.tipo,'principal',f.principal,'descripcion',f.descripcion)
            order by f.principal desc,f.id) from public.foto f where f.punto_interes_id=p.id),'[]'::jsonb) fotos
from public.punto_interes p join public.tipo_punto t on t.id=p.tipo_punto_id
left join public.edificio e on e.id=p.edificio_id left join public.sede s on s.id=p.sede_id;

create view public.v_ambiente_fuera_de_edificio with(security_invoker=true) as
select a.id,a.codigo,a.nombre,e.codigo edificio,a.sede_id,a.geom,
 round(st_distance(a.geom::geography,e.geom::geography)::numeric,2) distancia_m
from public.ambiente a join public.edificio e on e.id=a.edificio_id
where e.geom is not null and not st_covers(e.geom,a.geom);

-- Componentes secundarios por sede; las sedes independientes no se consideran un error entre sí.
create view public.v_via_desconectada with(security_invoker=true) as
with componentes as (
 select * from extensions.pgr_connectedcomponents(
   'select id::bigint, origen::bigint as source, destino::bigint as target, longitud_m::float8 as cost from public.via where origen is not null and destino is not null')
), tramos as (
 select v.*,c.component componente from public.via v left join componentes c on c.node=v.origen
), tamanos as (
 select sede_id,componente,count(*) cantidad from tramos group by sede_id,componente
), principales as (
 select distinct on(sede_id) sede_id,componente from tamanos order by sede_id,cantidad desc,componente
)
select t.id,t.codigo,t.sede_id,t.geom,t.componente from tramos t left join principales p on p.sede_id is not distinct from t.sede_id
where t.origen is null or t.destino is null or t.componente is distinct from p.componente;

create view public.v_entrada_sin_via with(security_invoker=true) as
select p.id,p.codigo,p.nombre,p.sede_id,p.geom from public.punto_interes p
join public.tipo_punto t on t.id=p.tipo_punto_id
where t.codigo='ENTRADA' and not exists(
 select 1 from public.via v where st_dwithin(p.geom::geography,v.geom::geography,2));
commit;
