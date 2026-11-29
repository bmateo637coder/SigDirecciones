begin;
set local search_path=public,extensions,pg_catalog;

create function public.buscar(texto text)
returns table(capa text,id integer,codigo text,texto_resultado text,tipo text,edificio text,sede text,lon double precision,lat double precision,relevancia integer)
language sql stable security invoker set search_path=pg_catalog,public,extensions as $$
with q as (select lower(extensions.unaccent('extensions.unaccent'::regdictionary,left(btrim(coalesce(texto,'')),200))) termino),
base as (
 select 'ambiente'::text capa,a.id,a.codigo,a.nombre etiqueta,a.tipo,a.edificio,a.sede,a.geom,
   concat_ws(' ',a.nombre,a.codigo,array_to_string(a.alias,' '),array_to_string(a.servicios,' '),u.nombre,u.sigla,
      array_to_string(u.alias,' '),array_to_string(u.servicios,' '),u.responsable) contenido
 from public.v_ambiente a left join public.unidad u on u.id=a.unidad_id
 union all
 select 'unidad',u.id,u.codigo,u.nombre,u.tipo,null,null,null::geometry,
   concat_ws(' ',u.nombre,u.codigo,u.sigla,array_to_string(u.alias,' '),array_to_string(u.servicios,' '),u.responsable)
 from public.unidad u where not exists(select 1 from public.ambiente a where a.unidad_id=u.id)
 union all
 select 'edificio',e.id,e.codigo,e.nombre,'edificio',e.codigo,s.codigo,e.centro,
   concat_ws(' ',e.nombre,e.codigo,array_to_string(e.alias,' '))
 from public.edificio e join public.sede s on s.id=e.sede_id
 union all
 select 'punto_interes',p.id,p.codigo,coalesce(p.nombre,p.tipo_nombre),p.tipo,p.edificio,p.sede,p.geom,
   concat_ws(' ',p.nombre,p.codigo,p.tipo_nombre,p.nota) from public.v_punto_interes p
), normalizada as (
 select b.*,lower(extensions.unaccent('extensions.unaccent'::regdictionary,b.contenido)) busqueda from base b
)
select b.capa,b.id,b.codigo,b.etiqueta,b.tipo,b.edificio,b.sede,st_x(b.geom),st_y(b.geom),
 case when lower(b.codigo)=q.termino then 100
      when lower(extensions.unaccent('extensions.unaccent'::regdictionary,b.etiqueta))=q.termino then 95
      when starts_with(lower(extensions.unaccent('extensions.unaccent'::regdictionary,b.etiqueta)),q.termino) then 80
      else 50 end puntaje
from normalizada b cross join q where q.termino<>'' and strpos(b.busqueda,q.termino)>0
order by puntaje desc,b.etiqueta,b.codigo limit 100;
$$;

create function public.cercanos_en_direccion(lon double precision,lat double precision,rumbo_grados double precision,
 apertura_grados double precision default 30,radio_m double precision default 80)
returns table(capa text,id integer,codigo text,nombre text,tipo text,categoria text,color text,icono text,
 distancia_m double precision,azimut_grados double precision,rumbo_relativo double precision,geojson jsonb)
language plpgsql stable security invoker set search_path=pg_catalog,public,extensions as $$
declare origen geometry;
begin
  if lon is null or lat is null or not(lon between -180 and 180) or not(lat between -90 and 90)
     or apertura_grados is null or not(apertura_grados between 0 and 360)
     or radio_m is null or not(radio_m between 0 and 1000)
     or (rumbo_grados is not null and not(rumbo_grados between -36000 and 36000)) then
    raise exception 'Coordenadas, rumbo, apertura o radio de consulta inválidos (radio máximo 1000 m).';
  end if;
  origen:=st_setsrid(st_makepoint(lon,lat),4326);
  return query
  with lugares as (
    select 'ambiente'::text capa,a.id,a.codigo,a.nombre,a.tipo,a.categoria,a.color,a.icono,a.geom from public.v_ambiente a
    union all select 'punto_interes',p.id,p.codigo,coalesce(p.nombre,p.tipo_nombre),p.tipo,p.categoria,p.color,p.icono,p.geom from public.v_punto_interes p
  ), cercanos as (
    select l.*,st_distance(origen::geography,l.geom::geography) distancia,
      coalesce(degrees(st_azimuth(origen::geography,l.geom::geography)),0) azimut
    from lugares l where st_dwithin(origen::geography,l.geom::geography,radio_m)
  ), orientados as (
    select c.*,case when $3 is null then null when distancia<0.01 then 0
      else degrees(atan2(sin(radians(c.azimut-$3)),cos(radians(c.azimut-$3)))) end relativo from cercanos c
  )
  select o.capa,o.id,o.codigo,o.nombre,o.tipo,o.categoria,o.color,o.icono,o.distancia,o.azimut,o.relativo,st_asgeojson(o.geom)::jsonb
  from orientados o where $3 is null or abs(o.relativo)<=apertura_grados/2
  order by o.distancia,abs(o.relativo),o.codigo limit 200;
end $$;

create function public.ruta(o_lon double precision,o_lat double precision,d_lon double precision,d_lat double precision,
 solo_accesible boolean default false,radio_m double precision default 15)
returns table(geojson jsonb,longitud_m numeric,tiempo_segundos numeric,puntos_interes jsonb,advertencias jsonb)
language plpgsql stable security invoker set search_path=pg_catalog,public,extensions as $$
declare o geometry; d geometry; no_id integer; nd_id integer; no_geom geometry; nd_geom geometry;
  trazado geometry; camino geometry; aristas text; seguridad jsonb; metros double precision;
begin
  if o_lon is null or o_lat is null or d_lon is null or d_lat is null
    or not(o_lon between -180 and 180) or not(d_lon between -180 and 180)
    or not(o_lat between -90 and 90) or not(d_lat between -90 and 90)
    or radio_m is null or not(radio_m between 0 and 1000) or solo_accesible is null then
    raise exception 'Coordenadas o parámetros de ruta inválidos (radio máximo 1000 m).';
  end if;
  o:=st_setsrid(st_makepoint(o_lon,o_lat),4326); d:=st_setsrid(st_makepoint(d_lon,d_lat),4326);
  -- No conectar ubicaciones lejanas mediante una línea arbitraria: máximo 100 m hasta la red.
  select n.id,n.geom into no_id,no_geom from public.via_nodo n
  where st_dwithin(n.geom::geography,o::geography,100)
  order by st_distance(n.geom::geography,o::geography),n.id limit 1;
  select n.id,n.geom into nd_id,nd_geom from public.via_nodo n
  where st_dwithin(n.geom::geography,d::geography,100)
  order by st_distance(n.geom::geography,d::geography),n.id limit 1;
  if no_id is null or nd_id is null then
    raise exception 'No hay red disponible a menos de 100 m del origen o destino para el modo seleccionado.';
  end if;
  if solo_accesible and (
      not exists(select 1 from public.via v where (v.origen=no_id or v.destino=no_id) and v.accesible is true)
      or not exists(select 1 from public.via v where (v.origen=nd_id or v.destino=nd_id) and v.accesible is true)) then
    raise exception 'No hay una ruta accesible confirmada hasta el nodo más cercano al origen o destino.';
  end if;
  aristas:='select id::bigint,origen::bigint as source,destino::bigint as target,extensions.st_length(geom::extensions.geography)::float8 as cost from public.via where origen is not null and destino is not null';
  if solo_accesible then aristas:=aristas||' and accesible is true'; end if;
  if no_id=nd_id then
    trazado:=st_makeline(array[o,no_geom,d]);
  else
    select st_makeline(case when p.node=v.origen then v.geom else st_reverse(v.geom) end order by p.path_seq)
    into camino from extensions.pgr_dijkstra(aristas,no_id::bigint,nd_id::bigint,false) p
    join public.via v on v.id=p.edge where p.edge<>-1;
    if camino is null then raise exception 'No hay una ruta que conecte el origen y el destino por la red disponible.'; end if;
    trazado:=st_makeline(array[st_makeline(o,no_geom),camino,st_makeline(nd_geom,d)]);
  end if;
  metros:=st_length(trazado::geography);
  with lugares as (
    select 'punto_interes'::text capa,p.id,p.codigo,coalesce(p.nombre,p.tipo_nombre) nombre,p.tipo,p.icono,p.color,p.geom
    from public.v_punto_interes p where p.tipo in ('EXTINTOR','BOTIQUIN','SALIDA_EMERGENCIA')
    union all select 'ambiente',a.id,a.codigo,a.nombre,a.tipo,a.icono,a.color,a.geom
    from public.v_ambiente a where a.tipo in ('CONSULTORIO','ENFERMERIA')
  )
  select coalesce(jsonb_agg(jsonb_build_object('capa',l.capa,'id',l.id,'codigo',l.codigo,'nombre',l.nombre,'tipo',l.tipo,
    'icono',l.icono,'color',l.color,'distancia_ruta_m',round(st_distance(l.geom::geography,trazado::geography)::numeric,1),
    'geojson',st_asgeojson(l.geom)::jsonb) order by l.codigo),'[]'::jsonb) into seguridad
  from lugares l where st_dwithin(l.geom::geography,trazado::geography,radio_m);
  return query select st_asgeojson(trazado)::jsonb,round(metros::numeric,1),round((metros/1.2)::numeric,1),seguridad,
    jsonb_build_object('conexion_origen_m',round(st_distance(o::geography,no_geom::geography)::numeric,1),
      'conexion_destino_m',round(st_distance(d::geography,nd_geom::geography)::numeric,1),
      'nota','Las conexiones entre las coordenadas y los nodos son aproximadas; no verifican accesos a edificios.',
      'solo_accesible',solo_accesible,'accesibilidad_desconocida_excluida',solo_accesible);
end $$;
commit;
