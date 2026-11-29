"""Reporte de fuentes y calidad espacial; nunca corrige ni modifica la base."""
import argparse
import re
from pathlib import Path
import sys

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from etl.comun import ROOT, leer, geometria, escribir_reporte
from etl.cargar import conexion, plan_completo


def validar_archivos():
    results = []
    for capa, path, _ in plan_completo():
        rows, duplicates, warnings = leer(path)
        invalid = []
        if capa != 'unidad':
            for index, row in enumerate(rows, 1):
                try:
                    geometria(row.get('GEOMETRY'), capa)
                except ValueError as error:
                    invalid.append({'fila': index, 'codigo': row.get('CODIGO'), 'motivo': str(error)})
        results.append({'archivo': str(path.relative_to(ROOT)), 'registros': len(rows),
                        'duplicados': sorted(duplicates), 'geometrias_invalidas': invalid,
                        'sin_codigo': sum(not r.get('CODIGO') for r in rows),
                        'sin_nombre': sum(not r.get('NOMBRE') for r in rows), 'advertencias': warnings})
    locations, _, _ = leer(ROOT / 'datos/unidad/ubicacion_direcciones.csv')
    buildings, _, _ = leer(ROOT / 'datos/shapefiles_base_osm/edificio.shp')
    codes = {r['CODIGO'] for r in buildings}
    mentioned = {c for r in locations for c in re.findall(r'\bM\d{3}\b', r.get('UBICACION') or '')}
    return {'modo': 'fuentes_sin_base', 'archivos': results,
            'directorio_textual': {'registros': len(locations), 'pendientes': sum(r.get('PENDIENTE') == 'S' for r in locations),
                                   'modulos_sin_codigo_exacto_en_edificio': sorted(mentioned - codes)},
            'nota': 'Validación espacial contra sedes/edificios y conectividad requieren --base. Las 17 referencias no son ambientes.'}


def validar_base(conn):
    from psycopg import sql
    with conn.transaction():
        conn.execute('set transaction read only')
        conn.execute('set local search_path=public,extensions,pg_catalog')
        counts, invalid = {}, {}
        for table in ('sede', 'edificio', 'unidad', 'ambiente', 'punto_interes', 'area', 'via', 'via_nodo'):
            counts[table] = conn.execute(sql.SQL('select count(*) from {}').format(sql.Identifier(table))).fetchone()[0]
            if table != 'unidad':
                invalid[table] = conn.execute(sql.SQL('select count(*) from {} where geom is null or st_isempty(geom) or not st_isvalid(geom)').format(sql.Identifier(table))).fetchone()[0]
        # pgr_connectedComponents por sede: no confunde campus físicamente separados.
        components = []
        for sede_id, code in conn.execute('select id,codigo from sede order by codigo'):
            edges = f'select id,origen as source,destino as target,longitud_m::float8 as cost from public.via where sede_id={int(sede_id)}'
            rows = conn.execute('select component,count(*) from pgr_connectedComponents(%s) group by component order by count(*) desc,component', (edges,)).fetchall()
            components.append({'sede': code, 'componentes': [{'componente': c, 'nodos': n} for c, n in rows]})
        outside = conn.execute("select to_jsonb(v)-'geom' from v_ambiente_fuera_de_edificio v").fetchall()
        entrances = conn.execute("select to_jsonb(v)-'geom' from v_entrada_sin_via v").fetchall()
        disconnected = conn.execute("select to_jsonb(v)-'geom' from v_via_desconectada v").fetchall()
        points = conn.execute('''select p.codigo,st_distance(p.geom::geography,e.geom::geography) distancia_m
            from punto_interes p join edificio e on e.id=p.edificio_id where not st_covers(e.geom,p.geom)''').fetchall()
        pending = conn.execute('''select
            (select count(*) from via where accesible is null),
            (select count(*) from edificio where pisos is null),
            (select count(*) from unidad u where tipo='carrera' and not exists(select 1 from ambiente a where a.unidad_id=u.id))''').fetchone()
        duplicate = {}
        for table in ('sede', 'edificio', 'unidad', 'ambiente', 'punto_interes', 'area', 'via'):
            duplicate[table] = conn.execute(sql.SQL('select codigo,count(*) from {} group by codigo having count(*)>1').format(sql.Identifier(table))).fetchall()
    return {'modo': 'base_solo_lectura', 'registros': counts, 'geometrias_invalidas_o_ausentes': invalid,
            'codigos_duplicados': duplicate, 'componentes_por_sede': components,
            'ambientes_fuera_edificio': [r[0] for r in outside], 'puntos_fuera_edificio': points,
            'vias_componentes_secundarios': [r[0] for r in disconnected],
            'entradas_sin_via_a_2m': [r[0] for r in entrances],
            'pendientes': dict(zip(('vias_accesibilidad_desconocida', 'edificios_pisos_desconocidos', 'carreras_sin_ambiente'), pending)),
            'nota': 'Componentes secundarios y cercanía no certifican transitabilidad. Cero ambientes significa levantamiento pendiente.'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base', action='store_true')
    parser.add_argument('--reporte', type=Path, default=ROOT / 'salidas/etl/calidad.json')
    args = parser.parse_args()
    if args.base:
        with conexion() as conn:
            result = validar_base(conn)
    else:
        result = validar_archivos()
    escribir_reporte(args.reporte, result)
    print(f'Reporte de calidad: {args.reporte}')


if __name__ == '__main__':
    main()
