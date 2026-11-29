"""Integración ETL con PostgreSQL portátil aislado, sin leer DATABASE_URL."""
from contextlib import contextmanager
import json
import hashlib
from pathlib import Path
import socket
import sys
import uuid

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import psycopg
from probar_sql import ROOT, LOCAL, CLUSTER, BIN, run
from etl.cargar import cargar_plan, plan_completo
from etl.comun import escribir_reporte


def verificar_originales():
    baseline = json.loads((ROOT / 'plan/insumos.sha256.json').read_text(encoding='utf8'))
    current = {path.relative_to(ROOT).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest()
               for folder in ('docs', 'datos') for path in (ROOT / folder).rglob('*') if path.is_file()}
    assert current == baseline, 'Los insumos no coinciden con las huellas originales'
    return len(current)


@contextmanager
def base_aislada():
    if not (BIN / 'postgres.exe').exists():
        raise RuntimeError('Ejecutar antes scripts/preparar_postgres_pruebas.py')
    if not (CLUSTER / 'PG_VERSION').exists():
        run('initdb', '-D', CLUSTER, '-U', 'sig_pruebas', '-A', 'trust', '--encoding=UTF8', '--locale=C')
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    database = 'sig_etl_' + uuid.uuid4().hex[:12]
    args = ['-X', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', str(port), '-U', 'sig_pruebas']
    started = False
    try:
        run('pg_ctl', '-D', CLUSTER, '-l', LOCAL / 'servidor.log', '-o', f'-p {port} -h 127.0.0.1', '-w', 'start')
        started = True
        run('psql', *args, '-d', 'postgres', '-c', f'create database {database}')
        stub = """
        do $$ begin
          if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
          if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
        end $$;
        create schema storage;
        create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
        create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,unique(bucket_id,name));
        alter table storage.objects enable row level security;
        grant usage on schema storage to anon,authenticated;
        grant select,insert,update,delete on storage.objects to anon,authenticated;
        """
        run('psql', *args, '-d', database, input_text=stub)
        for path in sorted((ROOT / 'supabase/migrations').glob('*.sql')) + sorted((ROOT / 'supabase/seed').glob('*.sql')):
            run('psql', *args, '-d', database, '-f', path)
        with psycopg.connect(host='127.0.0.1', port=port, user='sig_pruebas', dbname=database, autocommit=True) as conn:
            conn.execute('set search_path=public,extensions,pg_catalog')
            yield conn
    finally:
        if started:
            # Solo se elimina la base de nombre aleatorio creada por esta función.
            run('psql', *args, '-d', 'postgres', '-c', f'drop database if exists {database} with (force)')
            run('pg_ctl', '-D', CLUSTER, '-m', 'fast', '-w', 'stop')


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf8')
    verificar_originales()
    with base_aislada() as conn:
        preview = cargar_plan(conn, plan_completo(), simular=True)
        assert conn.execute('select count(*) from sede').fetchone()[0] == 0, 'Simulación escribió datos'
        print('Simulación revertida:', preview['totales'], flush=True)
        first = cargar_plan(conn, plan_completo())
        escribir_reporte(ROOT / 'salidas/etl/primera-carga.json', first)
        print('Primera carga:', first['totales'], flush=True)
        again = cargar_plan(conn, plan_completo())
        escribir_reporte(ROOT / 'salidas/etl/segunda-carga.json', again)
        print('Segunda carga:', again['totales'], flush=True)
        assert again['totales']['insertados'] == again['totales']['actualizados'] == 0, 'Carga no idempotente'
        assert first['totales']['insertados'] == again['totales']['sin_cambios']
        assert first['totales']['rechazados'] == again['totales']['rechazados']
        assert conn.execute("select count(*) from unidad where tipo='carrera' and grupo_id=10").fetchone()[0] == 98
        assert conn.execute("select count(*) from unidad where tipo='facultad' and grupo_id=9").fetchone()[0] == 18
        assert conn.execute('select count(*) from ambiente').fetchone()[0] == 0
        from etl.validar import validar_base
        quality = validar_base(conn)
        escribir_reporte(ROOT / 'salidas/etl/calidad-base.json', quality)
        from etl.pruebas import integracion
        checks = integracion(conn)
        from etl.exportar_rechazos import exportar
        import geopandas as gpd
        exports = exportar(ROOT / 'salidas/etl/primera-carga.json', ROOT / 'salidas/etl/rechazados_arcmap')
        assert len(exports) == 1 and exports[0]['registros'] == 15
        rejected = gpd.read_file(exports[0]['archivo'], engine='pyogrio').set_index('CODIGO')
        original = gpd.read_file(ROOT / 'datos/shapefiles_base_osm/via.shp', engine='pyogrio').set_index('CODIGO')
        assert all(geom.equals_exact(original.loc[code].geometry, 0) for code, geom in rejected.geometry.items())
        checks += 2
        verificar_originales()
        evidence = {'fase': 2, 'fecha': '2026-11-27', 'primera_carga': first['totales'],
                    'recarga': again['totales'], 'simulacion_revertida': True,
                    'pruebas_integracion': checks, 'calidad': quality,
                    'rechazos': [r for f in first['archivos'] for r in f['rechazados']],
                    'cuenta_externa_modificada': False, 'originales_modificados': False}
        escribir_reporte(ROOT / 'plan/verificacion-fase-2.json', evidence)
        print(f'Integración correcta: {checks} comprobaciones adicionales. Base aislada eliminada al salir.', flush=True)


if __name__ == '__main__':
    main()
