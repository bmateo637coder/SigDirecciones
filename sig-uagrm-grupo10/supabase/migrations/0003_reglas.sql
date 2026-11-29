begin;
set local search_path=public,extensions,pg_catalog;

create function public.tocar_actualizado() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
begin
  if tg_op='INSERT' then new.creado_en:=clock_timestamp();
  else new.creado_en:=old.creado_en; end if;
  new.actualizado_en:=clock_timestamp(); return new;
end $$;

create function public.preparar_poligono() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
begin
  if new.geom is not null and (st_isempty(new.geom) or not st_isvalid(new.geom)) then
    raise exception 'El polígono de % debe ser válido y no estar vacío.',tg_table_name;
  end if;
  new.area_m2:=case when new.geom is null then null else st_area(new.geom::geography) end;
  if tg_table_name='edificio' then
    new.centro:=case when new.geom is null then null else st_pointonsurface(new.geom) end;
    if exists(select 1 from public.ambiente a where a.edificio_id=new.id and new.pisos is not null and a.piso>=new.pisos)
       or exists(select 1 from public.punto_interes p where p.edificio_id=new.id and new.pisos is not null and p.piso>=new.pisos) then
      raise exception 'La cantidad de pisos dejaría ambientes o puntos en un piso inexistente.';
    end if;
    if new.geom is not null and (
      exists(select 1 from public.ambiente a where a.edificio_id=new.id and not st_dwithin(a.geom::geography,new.geom::geography,10)) or
      exists(select 1 from public.punto_interes p where p.edificio_id=new.id and not st_dwithin(p.geom::geography,new.geom::geography,10))) then
      raise exception 'El cambio del edificio dejaría ambientes o puntos a más de 10 m. Revise primero sus ubicaciones.';
    end if;
  end if;
  return new;
end $$;

create function public.sede_por_geometria() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
declare encontrada smallint; p geometry;
begin
  p:=st_pointonsurface(new.geom);
  select s.id into encontrada from public.sede s where st_covers(s.geom,p) order by s.id limit 1;
  if new.sede_id is not null and encontrada is distinct from new.sede_id then
    raise exception 'La sede indicada no coincide con la ubicación de %.',tg_table_name;
  end if;
  new.sede_id:=encontrada;
  if tg_table_name='area' then
    new.area_m2:=st_area(new.geom::geography);
  elsif tg_table_name='via' then
    new.longitud_m:=st_length(new.geom::geography);
    if new.longitud_m<=0 then raise exception 'La vía debe tener una longitud mayor que cero.'; end if;
    select n.id into new.origen from public.via_nodo n where st_asewkb(n.geom)=st_asewkb(st_startpoint(new.geom));
    select n.id into new.destino from public.via_nodo n where st_asewkb(n.geom)=st_asewkb(st_endpoint(new.geom));
  end if;
  return new;
end $$;

create function public.validar_ubicacion() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
declare e public.edificio%rowtype; encontrada smallint; distancia double precision;
begin
  if new.edificio_id is not null then
    select * into e from public.edificio where id=new.edificio_id for share;
    if not found then raise exception 'El edificio indicado no existe.'; end if;
    if new.sede_id is not null and new.sede_id<>e.sede_id then
      raise exception 'La sede indicada no coincide con la sede del edificio %.',e.codigo;
    end if;
    new.sede_id:=e.sede_id;
    if e.pisos is not null and new.piso>=e.pisos then
      raise exception 'Piso % inválido: el último piso de % es % (planta baja = 0).',new.piso,e.codigo,e.pisos-1;
    end if;
    if e.geom is not null then
      distancia:=st_distance(new.geom::geography,e.geom::geography);
      if distancia>10 then
        raise exception 'El punto está a % m del edificio %; la tolerancia máxima es 10 m.',round(distancia::numeric,2),e.codigo;
      end if;
    end if;
  else
    select s.id into encontrada from public.sede s where st_covers(s.geom,new.geom) order by s.id limit 1;
    if new.sede_id is not null and encontrada is distinct from new.sede_id then
      raise exception 'La sede indicada no coincide con la ubicación del punto.';
    end if;
    new.sede_id:=encontrada;
  end if;
  return new;
end $$;

create function public.sincronizar_sede_edificio() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
begin
  if new.sede_id is distinct from old.sede_id then
    update public.ambiente set sede_id=new.sede_id where edificio_id=new.id;
    update public.punto_interes set sede_id=new.sede_id where edificio_id=new.id;
  end if;
  return null;
end $$;

create function public.validar_unidad() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
declare padre public.unidad%rowtype;
begin
  perform pg_advisory_xact_lock(442,10);
  if new.padre_id is not null then
    if exists(with recursive ancestro as (
      select id,padre_id from public.unidad where id=new.padre_id
      union select u.id,u.padre_id from public.unidad u join ancestro a on u.id=a.padre_id
    ) select 1 from ancestro where id=new.id) then
      raise exception 'La jerarquía de unidades no puede contener ciclos.';
    end if;
    select * into padre from public.unidad where id=new.padre_id;
  end if;
  if new.tipo='carrera' and (new.padre_id is null or padre.tipo is distinct from 'facultad') then
    raise exception 'Una carrera debe tener como padre una facultad.';
  end if;
  if new.tipo='carrera' and split_part(new.codigo,'-',1)<>padre.codigo then
    raise exception 'El prefijo de la carrera debe coincidir con el código de su facultad.';
  end if;
  if new.tipo<>'facultad' and exists(select 1 from public.unidad where padre_id=new.id and tipo='carrera') then
    raise exception 'No se puede cambiar el tipo de una facultad que tiene carreras.';
  end if;
  if exists(select 1 from public.unidad where padre_id=new.id and tipo='carrera' and split_part(codigo,'-',1)<>new.codigo) then
    raise exception 'El nuevo código de facultad no coincide con el prefijo de sus carreras.';
  end if;
  return new;
end $$;

create function public.validar_ruta_foto() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
declare g text; elemento text;
begin
  select codigo into g from public.grupo where id=new.grupo_id;
  if new.ambiente_id is not null then select codigo into elemento from public.ambiente where id=new.ambiente_id;
  elsif new.edificio_id is not null then select codigo into elemento from public.edificio where id=new.edificio_id;
  elsif new.punto_interes_id is not null then select codigo into elemento from public.punto_interes where id=new.punto_interes_id;
  elsif new.area_id is not null then select codigo into elemento from public.area where id=new.area_id;
  end if;
  if split_part(new.ruta,'/',1) is distinct from g or split_part(new.ruta,'/',2) is distinct from elemento
     or split_part(new.ruta,'/',3) in ('.','..','') then
    raise exception 'La ruta de la foto debe ser <GRUPO>/<CODIGO del elemento>/<archivo>.';
  end if;
  return new;
end $$;

-- Un bloqueo anterior a la escritura serializa reconstrucciones concurrentes de la red.
create function public.bloquear_red() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
begin perform pg_advisory_xact_lock(442,22); return null; end $$;

create function public.armar_red() returns void language plpgsql security definer
set search_path=pg_catalog,public,extensions as $$
begin
  perform pg_advisory_xact_lock(442,22);
  insert into public.via_nodo(geom)
    select st_startpoint(v.geom) from public.via v
    union select st_endpoint(v.geom) from public.via v
  on conflict do nothing;
  update public.via v set origen=o.id,destino=d.id
  from public.via_nodo o,public.via_nodo d
  where st_asewkb(o.geom)=st_asewkb(st_startpoint(v.geom))
    and st_asewkb(d.geom)=st_asewkb(st_endpoint(v.geom))
    and (v.origen is distinct from o.id or v.destino is distinct from d.id);
  delete from public.via_nodo n where not exists(select 1 from public.via v where v.origen=n.id or v.destino=n.id);
end $$;
create function public.rehacer_red_trigger() returns trigger language plpgsql security definer
set search_path=pg_catalog,public,extensions as $$
begin perform public.armar_red(); return null; end $$;

do $$
declare t text;
begin
  foreach t in array array['grupo','sede','edificio','unidad','tipo_ambiente','tipo_punto','tipo_area','tipo_via','ambiente','punto_interes','area','via','foto'] loop
    execute format('create trigger z_auditoria before insert or update on public.%I for each row execute function public.tocar_actualizado()',t);
  end loop;
end $$;
create trigger a_poligono before insert or update on public.sede for each row execute function public.preparar_poligono();
create trigger a_poligono before insert or update on public.edificio for each row execute function public.preparar_poligono();
create trigger sede_edificio after update of sede_id on public.edificio for each row execute function public.sincronizar_sede_edificio();
create trigger a_ubicacion before insert or update on public.ambiente for each row execute function public.validar_ubicacion();
create trigger a_ubicacion before insert or update on public.punto_interes for each row execute function public.validar_ubicacion();
create trigger a_sede before insert or update on public.area for each row execute function public.sede_por_geometria();
create trigger a_sede before insert or update on public.via for each row execute function public.sede_por_geometria();
create trigger a_jerarquia before insert or update on public.unidad for each row execute function public.validar_unidad();
create trigger a_ruta before insert or update on public.foto for each row execute function public.validar_ruta_foto();
create trigger a_bloquear_red before insert or delete or update of geom on public.via for each statement execute function public.bloquear_red();
create trigger red_cambiada after insert or delete or update of geom on public.via for each statement execute function public.rehacer_red_trigger();

create function public.validar_color_categoria() returns trigger language plpgsql
set search_path=pg_catalog,public,extensions as $$
declare cantidad integer;
begin
  perform pg_advisory_xact_lock(hashtext(tg_table_name),hashtext(new.categoria));
  execute format('select count(distinct upper(color)) from public.%I where categoria=$1',tg_table_name)
    into cantidad using new.categoria;
  if cantidad>1 then raise exception 'Todos los tipos de una categoría deben usar el mismo color.'; end if;
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['tipo_ambiente','tipo_punto','tipo_area','tipo_via'] loop
    execute format('create constraint trigger color_categoria after insert or update on public.%I deferrable initially deferred for each row execute function public.validar_color_categoria()',t);
  end loop;
end $$;
commit;
