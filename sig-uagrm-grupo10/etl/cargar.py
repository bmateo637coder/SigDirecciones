"""CLI de carga: códigos -> claves, COPY temporal y upsert con aislamiento de errores."""
import argparse
from decimal import Decimal, InvalidOperation
from datetime import datetime, timezone
import os
from pathlib import Path
import sys
import uuid

from dotenv import load_dotenv
import psycopg
from psycopg import sql

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from etl.comun import BASE, ROOT, CODIGO, booleano, entero, fecha, geometria, leer, lista, escribir_reporte

# Solo columnas del modelo; ninguna entrada puede convertirse en un identificador SQL arbitrario.
CAMPOS = {
    'sede': 'codigo nombre tipo municipio direccion geom grupo_id',
    'edificio': 'codigo nombre alias sede_id uso pisos ascensor descripcion geom grupo_id',
    'unidad': 'codigo nombre sigla alias tipo padre_id responsable cargo_responsable descripcion servicios correo web grupo_id',
    'ambiente': 'codigo nombre alias tipo_ambiente_id unidad_id edificio_id sede_id piso referencia encargado telefono horario servicios descripcion verificado_en geom grupo_id',
    'punto_interes': 'codigo tipo_punto_id nombre edificio_id sede_id piso accesible nota extintor_agente extintor_kg extintor_vence verificado_en geom grupo_id',
    'area': 'codigo tipo_area_id nombre sede_id unidad_id material capacidad acceso nota verificado_en geom grupo_id',
    'via': 'codigo tipo_via_id nombre sede_id superficie techado accesible verificado_en geom grupo_id',
}
RENOMBRES = {'descripcion': 'DESCRIP', 'responsable': 'RESPONSABL', 'cargo_responsable': 'CARGO',
             'verificado_en': 'VERIFICADO', 'extintor_agente': 'EXT_AGENTE',
             'extintor_kg': 'EXT_KG', 'extintor_vence': 'EXT_VENCE'}
TIPOS = {'ambiente': 'tipo_ambiente', 'punto_interes': 'tipo_punto', 'area': 'tipo_area', 'via': 'tipo_via'}


def plan_completo():
    return [('unidad', ROOT / 'datos/unidad/facultades.csv', 9),
            ('unidad', ROOT / 'datos/unidad/unidad_carreras_grupo10.csv', 10)] + [
        (capa, BASE / f'{capa}.shp', 10) for capa in ('sede', 'edificio', 'area', 'via', 'punto_interes')]


class Cargador:
    def __init__(self, conn):
        self.conn = conn
        self.cache = {}

    def referencia(self, table, code, obligatorio=False):
        if code is None:
            if obligatorio:
                raise ValueError(f'Falta código de {table}')
            return None
        if table not in self.cache:
            self.cache[table] = dict(self.conn.execute(sql.SQL('select codigo,id from public.{}').format(sql.Identifier(table))).fetchall())
        if code not in self.cache[table]:
            raise ValueError(f'Código no encontrado en {table}: {code}')
        return self.cache[table][code]

    def convertir(self, capa, row, group, base, warnings):
        code = row.get('CODIGO')
        if not isinstance(code, str) or not CODIGO.fullmatch(code):
            raise ValueError('CODIGO obligatorio: mayúsculas, números y guiones')
        result = {}
        for field in CAMPOS[capa].split():
            value = row.get(RENOMBRES.get(field, field.upper()))
            if field == 'grupo_id':
                value = 10 if base else entero(row.get('GRUPO')) or group
                if not 1 <= value <= 22:
                    raise ValueError('GRUPO debe estar entre 1 y 22')
            elif field == 'geom':
                value = geometria(row.get('GEOMETRY'), capa)
            elif field in ('alias', 'servicios'):
                value = lista(value)
            elif field in ('ascensor', 'accesible', 'techado'):
                value = booleano(value)
            elif field in ('pisos', 'piso', 'capacidad'):
                value = entero(value)
                if value is not None and not -32768 <= value <= 32767:
                    raise ValueError(f'{field}: fuera del rango smallint')
            elif field in ('verificado_en', 'extintor_vence'):
                value = None if base and field == 'verificado_en' else fecha(value)
            elif field == 'extintor_kg':
                if value is not None:
                    value = Decimal(str(value))
                    if not value.is_finite() or not 0 < value < Decimal('999.95'):
                        raise ValueError('EXT_KG fuera del rango positivo numeric(4,1)')
            elif field == 'padre_id':
                parent = row.get('PADRE')
                if row.get('TIPO') == 'carrera':
                    inferred = code.split('-', 1)[0]
                    if parent is not None and parent != inferred:
                        raise ValueError('PADRE no coincide con el prefijo de carrera')
                    parent = inferred
                value = self.referencia('unidad', parent, row.get('TIPO') == 'carrera')
            elif field.endswith('_id'):
                table = field[:-3]
                key = 'TIPO' if table.startswith('tipo_') else table.upper()
                value = self.referencia(table, row.get(key), table.startswith('tipo_'))
            elif field == 'nombre' and value is None and capa == 'edificio':
                value = code
                warnings.append({'codigo': code, 'motivo': 'Edificio sin NOMBRE: etiqueta provisional igual a CODIGO'})
            elif field == 'acceso' and value is None:
                value = 'publico'
                warnings.append({'codigo': code, 'motivo': 'ACCESO vacío: valor por defecto del modelo, sin verificación de campo'})
            if field == 'nombre' and capa in ('sede', 'edificio', 'unidad', 'ambiente') and not value:
                raise ValueError('NOMBRE obligatorio')
            if isinstance(value, str) and '\ufffd' in value:
                warnings.append({'codigo': code, 'campo': field, 'motivo': 'El texto fuente contiene U+FFFD; revisar codificación original, sin sustitución automática'})
            result[field] = value
        return result

    def cargar_archivo(self, capa, path, group=10):
        if capa not in CAMPOS:
            raise ValueError('Capa no admitida')
        path = Path(path).resolve()
        if 'ambiente_referencia' in path.stem.lower():
            raise ValueError('ambiente_referencia es solo referencia y no se importa')
        base = path.is_relative_to(BASE)
        if base and group != 10:
            raise ValueError('La base OSM debe atribuirse al grupo 10')
        rows, duplicate, warnings = leer(path)
        report = {'capa': capa, 'archivo': str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else path.name,
                  'leidos': len(rows), 'insertados': 0, 'actualizados': 0, 'sin_cambios': 0,
                  'rechazados': [], 'advertencias': warnings}
        prepared = []
        for index, row in enumerate(rows, 1):
            try:
                if row.get('CODIGO') in duplicate:
                    raise ValueError('CODIGO duplicado en el archivo: se rechazan todas sus ocurrencias')
                record = self.convertir(capa, row, group, base, warnings)
                prepared.append((index, record))
            except (ValueError, TypeError, OverflowError, InvalidOperation) as error:
                report['rechazados'].append({'fila': index, 'codigo': row.get('CODIGO'), 'motivo': str(error)})
        if not prepared:
            return report
        columns = CAMPOS[capa].split()
        stage = 'etl_' + uuid.uuid4().hex
        names = sql.SQL(',').join(map(sql.Identifier, columns))
        table = sql.Identifier('public', capa)
        temp = sql.Identifier(stage)
        self.conn.execute('select pg_advisory_xact_lock(442,23)')
        # Evita que una recarga OSM borre una verificación de campo posterior.
        existing = dict(self.conn.execute(sql.SQL('select codigo,{} from {}').format(
            sql.Identifier('verificado_en') if 'verificado_en' in columns else sql.SQL('null'), table)).fetchall())
        if base and 'verificado_en' in columns:
            safe = []
            for index, record in prepared:
                if existing.get(record['codigo']) is not None:
                    report['rechazados'].append({'fila': index, 'codigo': record['codigo'], 'motivo': 'Registro verificado: no se sobrescribe con fuente OSM sin verificar'})
                else:
                    safe.append((index, record))
            prepared = safe
        self.conn.execute(sql.SQL('create temporary table {} on commit drop as select {},0::integer as _fila from {} with no data').format(temp, names, table))
        with self.conn.cursor().copy(sql.SQL('copy {} ({},_fila) from stdin').format(temp, names)) as copy:
            for index, record in prepared:
                copy.write_row([record[c] for c in columns] + [index])
        updates = [c for c in columns if c != 'codigo']
        assignments = sql.SQL(',').join(sql.SQL('{}=excluded.{}').format(sql.Identifier(c), sql.Identifier(c)) for c in updates)
        comparisons = sql.SQL(' or ').join(sql.SQL('dest.{} is distinct from excluded.{}').format(sql.Identifier(c), sql.Identifier(c)) for c in updates)
        statement = sql.SQL('insert into {} as dest ({}) select {} from {} where _fila=any(%s) order by _fila on conflict(codigo) do update set {} where {} returning codigo').format(table, names, names, temp, assignments, comparisons)

        def batch(items):
            if not items:
                return
            try:
                with self.conn.transaction():
                    changed = {r[0] for r in self.conn.execute(statement, ([i for i, _ in items],)).fetchall()}
            except psycopg.Error as error:
                if not isinstance(error, (psycopg.IntegrityError, psycopg.DataError, psycopg.errors.RaiseException)):
                    raise
                if len(items) > 1:
                    middle = len(items) // 2
                    batch(items[:middle])
                    batch(items[middle:])
                else:
                    index, record = items[0]
                    report['rechazados'].append({'fila': index, 'codigo': record['codigo'],
                                                 'motivo': error.diag.message_primary, 'sqlstate': error.sqlstate})
            else:
                for _, record in items:
                    code = record['codigo']
                    key = 'sin_cambios' if code not in changed else 'actualizados' if code in existing else 'insertados'
                    report[key] += 1
        batch(prepared)
        self.conn.execute(sql.SQL('drop table {}').format(temp))
        self.cache.pop(capa, None)
        return report


def cargar_plan(conn, plan, simular=False):
    report = {'fecha': datetime.now(timezone.utc).isoformat(), 'simulacion': simular, 'archivos': [],
              'omitidos': [{'archivo': 'ambiente_referencia.shp', 'registros': 17, 'motivo': 'Referencia sin CODIGO; no son oficinas levantadas'}] if plan == plan_completo() else []}
    with conn.transaction(force_rollback=simular):
        conn.execute('set local search_path=public,extensions,pg_catalog')
        loader = Cargador(conn)
        for capa, path, group in plan:
            report['archivos'].append(loader.cargar_archivo(capa, path, group))
    report['totales'] = {key: sum(r[key] for r in report['archivos']) for key in ('leidos', 'insertados', 'actualizados', 'sin_cambios')}
    report['totales']['rechazados'] = sum(len(r['rechazados']) for r in report['archivos'])
    return report


def conexion():
    load_dotenv(ROOT / '.env', override=False)
    url = os.environ.get('DATABASE_URL')
    if not url:
        raise ValueError('Falta DATABASE_URL en el entorno o .env local')
    try:
        return psycopg.connect(url, autocommit=True, connect_timeout=15)
    except psycopg.Error:
        raise ValueError('No se pudo conectar a PostgreSQL; revisar DATABASE_URL y conectividad (credenciales omitidas)') from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--todo', action='store_true')
    parser.add_argument('--capa', choices=CAMPOS)
    parser.add_argument('--archivo', type=Path)
    parser.add_argument('--grupo', type=int, default=10)
    parser.add_argument('--simular', action='store_true', help='Ejecuta reglas y revierte toda la transacción')
    parser.add_argument('--permitir-pruebas', action='store_true', help='Solo permite ejemplos con --simular')
    parser.add_argument('--reporte', type=Path, default=ROOT / 'salidas/etl/carga.json')
    args = parser.parse_args()
    if args.todo and (args.capa or args.archivo) or not args.todo and not (args.capa and args.archivo):
        parser.error('Usar --todo o bien --capa y --archivo')
    if args.todo and args.grupo != 10:
        parser.error('--todo conserva facultades grupo 9 y base/carreras grupo 10')
    # Se valida la salida antes de efectuar cualquier escritura de base.
    target = args.reporte.resolve()
    if any(target.is_relative_to(ROOT / folder) for folder in ('datos', 'docs')):
        parser.error('El reporte no puede escribirse en datos/ ni docs/')
    try:
        if args.archivo:
            rows, _, _ = leer(args.archivo)
            synthetic = any(row.get('PRUEBA') in (True, 'S') or str(row.get('CODIGO', '')).startswith('PRUEBA-') for row in rows)
            if synthetic and not (args.permitir_pruebas and args.simular):
                parser.error('Datos sintéticos: requieren --permitir-pruebas --simular')
        with conexion() as conn:
            result = cargar_plan(conn, plan_completo() if args.todo else [(args.capa, args.archivo, args.grupo)], args.simular)
        escribir_reporte(target, result)
        print(('SIMULACIÓN REVERTIDA: ' if args.simular else 'CARGA CONFIRMADA: ') + str(result['totales']))
        print(f'Reporte: {target}')
        return 1 if result['totales']['rechazados'] else 0
    except (ValueError, psycopg.Error) as error:
        print(str(error) if isinstance(error, ValueError) else f'Error de base {error.sqlstate}; transacción revertida, revisar esquema/permisos.', file=sys.stderr)
        return 2
    except Exception as error:
        print(f'No se completó la carga ({type(error).__name__}); revisar archivo y permisos. Transacción revertida si seguía abierta.', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
