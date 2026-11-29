"""Crea resultados de referencia con ruta() real, en una base temporal aislada."""
import json
from pathlib import Path
import sys

from probar_etl import base_aislada, verificar_originales
from etl.cargar import cargar_plan, plan_completo

ROOT = Path(__file__).resolve().parents[1]


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf8')
    verificar_originales()
    cases = []
    with base_aislada() as conn:
        cargar_plan(conn, plan_completo())

        def point(sede, extremo='start', offset=0):
            expression = 'st_startpoint(v.geom)' if extremo == 'start' else 'st_endpoint(v.geom)'
            return list(conn.execute(f'select st_x({expression}),st_y({expression}) from via v join sede s on s.id=v.sede_id where s.codigo=%s and not exists(select 1 from v_via_desconectada x where x.id=v.id) order by v.codigo offset %s limit 1', (sede, offset)).fetchone())

        def case(name, o, d, accessible=False, radio=15, extra=None, confirmed=None):
            entry = {'nombre': name, 'origen': {'lon': o[0], 'lat': o[1], 'nombre': 'Origen de prueba'},
                     'destino': {'lon': d[0], 'lat': d[1], 'nombre': 'Destino de prueba'},
                     'soloAccesible': accessible, 'radio': radio, 'extra_features': extra or [], 'vias_accesibles_prueba': confirmed or []}
            try:
                row = conn.execute('select to_jsonb(r) from public.ruta(%s,%s,%s,%s,%s,%s) r', (*o, *d, accessible, radio)).fetchone()
                entry['resultado'] = row[0]
            except Exception as error:
                if getattr(error, 'sqlstate', None) != 'P0001':
                    raise
                entry['error'] = error.diag.message_primary
            cases.append(entry)

        o, d = point('CU'), point('CU', 'end', 20)
        case('CU: recorrido real', o, d)
        case('CU: regreso', d, o)
        case('Campus: recorrido real', point('CAMPUS'), point('CAMPUS', 'end', 15))
        case('Vallecito: recorrido real', point('VALLECITO'), point('VALLECITO', 'end', 10))
        case('Origen y destino en el mismo nodo', o, o)
        offset = list(conn.execute('select st_x(g),st_y(g) from (select st_project(st_setsrid(st_makepoint(%s,%s),4326)::geography,7,0)::geometry g) x', o).fetchone())
        case('Conexión aproximada de 7 metros', offset, d)
        curve = conn.execute('select st_x(st_startpoint(geom)),st_y(st_startpoint(geom)),st_x(st_endpoint(geom)),st_y(st_endpoint(geom)) from via where st_npoints(geom)>2 order by codigo limit 1').fetchone()
        case('Vía con vértices intermedios', list(curve[:2]), list(curve[2:]))
        case('Vía con vértices en sentido inverso', list(curve[2:]), list(curve[:2]))
        # La base entregada no tiene ningún tramo con accesible=true.
        # Se confirma uno solo en una transacción revertida, para probar la rama positiva.
        with conn.transaction(force_rollback=True):
            true_edge = conn.execute('select codigo,st_x(st_startpoint(geom)),st_y(st_startpoint(geom)),st_x(st_endpoint(geom)),st_y(st_endpoint(geom)) from via order by codigo limit 1').fetchone()
            conn.execute('update via set accesible=true where codigo=%s', (true_edge[0],))
            case('Accesibilidad confirmada solo en fixture revertido', list(true_edge[1:3]), list(true_edge[3:]), True, confirmed=[true_edge[0]])
        unknown = conn.execute('''select st_x(st_startpoint(v.geom)),st_y(st_startpoint(v.geom)),st_x(st_endpoint(v.geom)),st_y(st_endpoint(v.geom))
            from via v where accesible is null and not exists(select 1 from via w where (w.origen=v.origen or w.destino=v.origen) and w.accesible is true) order by codigo limit 1''').fetchone()
        case('Accesibilidad desconocida excluida', list(unknown[:2]), list(unknown[2:]), True)
        case('Sedes sin conexión', o, point('CAMPUS'))
        case('Coordenada fuera de la red', [0, 0], o)
        # Solo en la transacción de prueba. Nunca se exporta a web/public/.
        with conn.transaction(force_rollback=True):
            for code, tipo, metros in [('PRUEBA-EXT-0', 'EXTINTOR', 0), ('PRUEBA-BOT-5', 'BOTIQUIN', 5), ('PRUEBA-EXT-40', 'EXTINTOR', 40)]:
                conn.execute('''insert into punto_interes(codigo,tipo_punto_id,geom,grupo_id)
                    select %s,id,st_project(st_setsrid(st_makepoint(%s,%s),4326)::geography,%s,0)::geometry,10 from tipo_punto where codigo=%s''', (code, *o, metros, tipo))
            extra = [r[0] for r in conn.execute("""select jsonb_build_object('type','Feature','geometry',geojson,'properties',
                (to_jsonb(p)-'geom'-'geojson')||jsonb_build_object('capa','punto_interes')) from v_punto_interes p where codigo like 'PRUEBA-%%' order by codigo""")]
            conn.execute('''insert into ambiente(codigo,nombre,tipo_ambiente_id,geom,grupo_id)
                select 'PRUEBA-SALUD','Consultorio solo de prueba',id,
                st_project(st_setsrid(st_makepoint(%s,%s),4326)::geography,3,0)::geometry,10
                from tipo_ambiente where codigo='CONSULTORIO' ''', o)
            extra += [r[0] for r in conn.execute("""select jsonb_build_object('type','Feature','geometry',geojson,'properties',
                (to_jsonb(p)-'geom'-'geojson')||jsonb_build_object('capa','ambiente')) from v_ambiente p where codigo='PRUEBA-SALUD'""")]
            case('Servicios de prueba cerca de la ruta', o, d, extra=extra)
            case('Radio cero y punto sobre el origen', o, d, radio=0, extra=extra)
        assert conn.execute("select count(*) from punto_interes where codigo like 'PRUEBA-%%'").fetchone()[0] == 0
        assert conn.execute("select count(*) from ambiente where codigo='PRUEBA-SALUD'").fetchone()[0] == 0
        assert sum('resultado' in c for c in cases) >= 8
        target = ROOT / 'web/tests/fixtures/rutas-postgis.json'
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps({'origen': 'public.ruta() con PostGIS/pgRouting local, base temporal; puntos PRUEBA solo en fixtures', 'casos': cases}, ensure_ascii=False, indent=2, default=str) + '\n', encoding='utf8')
    verificar_originales()
    print(f'{len(cases)} casos SQL de referencia generados; fixtures revertidos y base temporal eliminada.')


if __name__ == '__main__':
    main()
