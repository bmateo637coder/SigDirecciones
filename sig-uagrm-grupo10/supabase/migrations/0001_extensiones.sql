-- Ejecutar con el propietario de una base nueva. No elimina objetos existentes.
begin;
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
create extension if not exists pgrouting with schema extensions;
create extension if not exists unaccent with schema extensions;
do $$
begin
  if exists (select 1 from pg_extension e join pg_namespace n on n.oid=e.extnamespace
             where e.extname in ('postgis','pgrouting','unaccent') and n.nspname<>'extensions') then
    raise exception 'Las extensiones del proyecto deben estar en el esquema extensions. Revise su instalación antes de continuar; no se moverán automáticamente.';
  end if;
end $$;
commit;
