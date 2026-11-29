"""Ejecuta migraciones y pruebas en PostgreSQL 17 aislado. No lee DATABASE_URL."""
from pathlib import Path
import json
import os
import socket
import subprocess
import sys
import uuid
import tempfile

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / 'salidas/postgres-pruebas'
BIN = LOCAL / 'pgsql/bin'
CLUSTER = LOCAL / 'cluster'
FLAGS = subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0


def run(exe: str, *args: str, input_text: str | None = None) -> str:
    # pg_ctl inicia un nieto que puede heredar pipes en Windows; un archivo evita esperar su EOF.
    with tempfile.TemporaryFile(mode='w+', encoding='utf8', errors='replace') as output:
        result = subprocess.run([str(BIN / (exe + '.exe')), *map(str, args)], input=input_text,
                                encoding='utf8', errors='replace', stdout=output, stderr=subprocess.STDOUT,
                                creationflags=FLAGS, env={**os.environ, 'PGCLIENTENCODING': 'UTF8'})
        output.seek(0)
        text = output.read()
    if result.returncode:
        raise RuntimeError(f'{exe} terminó con código {result.returncode}:\n{text}')
    return text


def main() -> None:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf8')
    if not (BIN / 'postgres.exe').exists():
        raise SystemExit('Primero ejecuta: python scripts/preparar_postgres_pruebas.py')
    if not (CLUSTER / 'PG_VERSION').exists():
        print(run('initdb', '-D', CLUSTER, '-U', 'sig_pruebas', '-A', 'trust', '--encoding=UTF8', '--locale=C'), flush=True)
    with socket.socket() as available:
        available.bind(('127.0.0.1', 0))
        port = available.getsockname()[1]
    database = 'sig_prueba_' + uuid.uuid4().hex[:12]
    args = ['-X', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', str(port), '-U', 'sig_pruebas']
    started = False
    log = []
    try:
        print(run('pg_ctl', '-D', CLUSTER, '-l', LOCAL / 'servidor.log', '-o', f'-p {port} -h 127.0.0.1', '-w', 'start'), flush=True)
        started = True
        log.append(run('psql', *args, '-d', 'postgres', '-c', f'create database {database};'))
        stub = """
        create role anon nologin;
        create role authenticated nologin;
        create schema storage;
        create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
        create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text,unique(bucket_id,name));
        alter table storage.objects enable row level security;
        grant usage on schema storage to anon,authenticated;
        grant select,insert,update,delete on storage.objects to anon,authenticated;
        """
        # Los roles son del clúster. En otra ejecución pueden existir.
        stub = stub.replace('create role anon nologin;', "do $$ begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if; end $$;")
        stub = stub.replace('create role authenticated nologin;', "do $$ begin if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if; end $$;")
        log.append(run('psql', *args, '-d', database, input_text=stub))
        files = sorted((ROOT / 'supabase/migrations').glob('*.sql')) + sorted((ROOT / 'supabase/seed').glob('*.sql'))
        for path in files:
            print('Aplicando', path.relative_to(ROOT), flush=True)
            log.append(run('psql', *args, '-d', database, '-f', path))
        # El seed debe ser repetible y no duplicar catálogos.
        log.append(run('psql', *args, '-d', database, '-f', ROOT / 'supabase/seed/0100_catalogos.sql'))
        versions = run('psql', *args, '-d', database, '-At', '-c',
                       "select json_build_object('postgres',current_setting('server_version'),'postgis',extensions.postgis_lib_version(),'pgrouting',extensions.pgr_version());")
        print(versions, flush=True)
        result = run('psql', *args, '-d', database, '-f', ROOT / 'supabase/pruebas.sql')
        log.append(result)
        count = result.count('NOTICE:  OK:')
        print(f'{count} pruebas SQL correctas. Escenario sintético revertido con ROLLBACK.', flush=True)
        evidence = {'fase': 1, 'fecha': '2026-11-27', 'motor': json.loads(versions.strip()),
                    'migraciones': len(files) - 1, 'seed_repetido': True, 'pruebas_correctas': count, 'estado': 'pruebas_sql_correctas',
                    'storage': 'Tablas mínimas aisladas para probar políticas SQL; no prueba el servicio HTTP de Supabase ni Auth.'}
        (ROOT / 'plan/verificacion-fase-1.json').write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding='utf8')
    except Exception as error:
        log.append(str(error))
        raise
    finally:
        (LOCAL / 'pruebas.log').write_text('\n'.join(log), encoding='utf8')
        if started:
            print(run('pg_ctl', '-D', CLUSTER, '-m', 'fast', '-w', 'stop'), flush=True)


if __name__ == '__main__':
    main()
