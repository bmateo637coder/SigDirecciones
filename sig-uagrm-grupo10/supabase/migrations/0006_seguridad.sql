begin;
-- Evita crear objetos que puedan suplantar funciones usadas por SECURITY DEFINER.
revoke create on schema public from public,anon,authenticated;
grant usage on schema public,extensions to anon,authenticated;

do $$
declare t text; secuencia text;
begin
  foreach t in array array['grupo','sede','edificio','unidad','tipo_ambiente','tipo_punto','tipo_area','tipo_via','ambiente','punto_interes','area','via','via_nodo','foto'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated',t);
    execute format('grant select on public.%I to anon,authenticated',t);
    execute format('create policy lectura_publica on public.%I for select to anon,authenticated using (true)',t);
    if t not in ('grupo','via_nodo') then
      execute format('grant insert,update,delete on public.%I to authenticated',t);
      if starts_with(t,'tipo_') then
        execute format('create policy escritura_equipo on public.%I for all to authenticated using (true) with check (true)',t);
      else
        -- Base propia del grupo 10: los aportes de otros grupos son consultables, no editables desde esta app.
        execute format('create policy insertar_grupo10 on public.%I for insert to authenticated with check (grupo_id=10)',t);
        execute format('create policy actualizar_grupo10 on public.%I for update to authenticated using (grupo_id=10) with check (grupo_id=10)',t);
        execute format('create policy borrar_grupo10 on public.%I for delete to authenticated using (grupo_id=10)',t);
      end if;
      secuencia:=pg_get_serial_sequence('public.'||t,'id');
      if secuencia is not null then execute format('grant usage,select on sequence %s to authenticated',secuencia); end if;
    end if;
  end loop;
end $$;

grant select on public.v_leyenda,public.v_ambiente,public.v_punto_interes,
 public.v_ambiente_fuera_de_edificio,public.v_via_desconectada,public.v_entrada_sin_via to anon,authenticated;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure firma from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in (
      'tocar_actualizado','preparar_poligono','sede_por_geometria','validar_ubicacion','sincronizar_sede_edificio',
      'validar_unidad','validar_ruta_foto','bloquear_red','armar_red','rehacer_red_trigger','validar_color_categoria',
      'buscar','ruta','cercanos_en_direccion') loop
    execute format('revoke all on function %s from public,anon,authenticated',f.firma);
  end loop;
end $$;
grant execute on function public.buscar(text),
 public.ruta(double precision,double precision,double precision,double precision,boolean,double precision),
 public.cercanos_en_direccion(double precision,double precision,double precision,double precision,double precision) to anon,authenticated;

create function public.ruta_foto_permitida(nombre text) returns boolean
language sql stable security invoker set search_path=pg_catalog,public,extensions as $$
select nombre ~ '^[A-Z0-9]+(-[A-Z0-9]+)*/[A-Z0-9]+(-[A-Z0-9]+)*/[^/]+$'
 and split_part(nombre,'/',3) not in ('.','..')
 and exists(select 1 from public.grupo g where g.id=10 and g.codigo=split_part(nombre,'/',1))
 and exists(select 1 from (
   select codigo,grupo_id from public.edificio union all select codigo,grupo_id from public.ambiente
   union all select codigo,grupo_id from public.punto_interes union all select codigo,grupo_id from public.area
 ) e where e.codigo=split_part(nombre,'/',2) and e.grupo_id=10);
$$;
revoke all on function public.ruta_foto_permitida(text) from public,anon;
grant execute on function public.ruta_foto_permitida(text) to authenticated;

-- En Supabase estas tablas ya existen: no se recrean ni se altera su propietario.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('fotos','fotos',true,10485760,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy fotos_lectura on storage.objects for select to anon,authenticated using(bucket_id='fotos');
create policy fotos_subir on storage.objects for insert to authenticated
 with check(bucket_id='fotos' and public.ruta_foto_permitida(name));
create policy fotos_actualizar on storage.objects for update to authenticated
 using(bucket_id='fotos' and public.ruta_foto_permitida(name))
 with check(bucket_id='fotos' and public.ruta_foto_permitida(name));
create policy fotos_borrar on storage.objects for delete to authenticated
 using(bucket_id='fotos' and public.ruta_foto_permitida(name));
commit;
