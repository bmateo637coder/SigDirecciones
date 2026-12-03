"""Revisión acotada de las oficinas confirmadas por el usuario el 3/12/2026.

Sin --aplicar no escribe en MapDir. Nunca crea oficinas ni mueve geometrías.
La instantánea privada permite rechazar cambios concurrentes antes de actualizar.
"""
import argparse
import json
import re
from pathlib import Path
from datetime import date

import psycopg
from psycopg.rows import dict_row
from dotenv import dotenv_values
from shapely.geometry import shape, mapping

BASE = Path(__file__).resolve().parents[1]


def ejecutar(aplicar=False, solo_referencias=False):
    anterior = json.loads((BASE / 'salidas/revision-final/estado-inicial.json').read_text(encoding='utf8'))
    env = dotenv_values(BASE / '.env')
    with psycopg.connect(env['DATABASE_URL'], connect_timeout=20, row_factory=dict_row) as conn:
        conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
        if not aplicar:
            conn.execute('SET TRANSACTION READ ONLY')
        edificios = conn.execute('SELECT id,codigo,nombre,sede_id,ST_AsGeoJSON(geom)::json AS geometry FROM edificio').fetchall()
        oficinas = conn.execute('SELECT *,ST_AsGeoJSON(geom)::json AS geometry FROM ambiente ORDER BY id' + (' FOR UPDATE' if aplicar else '')).fetchall()
        actuales = {a['id']: a for a in oficinas}
        unidades = conn.execute("SELECT id,codigo,nombre FROM unidad WHERE tipo='carrera'").fetchall()
        origen = json.loads((BASE / 'web/public/datos/ubicaciones.json').read_text(encoding='utf8'))['ubicaciones']
        indices = {u['codigo']: u for u in unidades}
        cambios = []
        fuera = []
        for a in ([] if solo_referencias else anterior['oficinas']):
            b = actuales.get(a['id'])
            if not b or b['grupo_id'] != 10 or any(str(b[k]) != str(a[k]) for k in ['codigo', 'unidad_id', 'actualizado_en']) or b['geometry'] != a['geometry']:
                raise ValueError('Una oficina cambió desde la auditoría; revisar antes de continuar.')
            candidatos = [e for e in edificios if e['sede_id'] == b['sede_id'] and shape(e['geometry']).covers(shape(b['geometry']))]
            edificio = candidatos[0]['id'] if len(candidatos) == 1 else None
            if not candidatos:
                fuera.append(b['codigo'])
            if aplicar:
                conn.execute('UPDATE ambiente SET verificado_en=COALESCE(verificado_en,%s), edificio_id=COALESCE(edificio_id,%s) WHERE id=%s', (date(2026, 12, 3), edificio, b['id']))
            cambios.append({'id': b['id'], 'codigo': b['codigo'], 'edificio_vinculado': b['edificio_id'] or edificio})
        if aplicar:
            despues = conn.execute('SELECT id,ST_AsGeoJSON(geom)::json AS geometry FROM ambiente ORDER BY id').fetchall()
            if any(d['geometry'] != actuales[d['id']]['geometry'] for d in despues):
                raise ValueError('La geometría cambió: se revierte la transacción.')
        existentes = {a['unidad_id'] for a in oficinas}
        # Correlación documental, sin renombrar los edificios del usuario: el
        # insumo OSM entregado identifica el módulo 244 por addr:housenumber.
        # Su geometría debe coincidir exactamente con un edificio de MapDir.
        osm = json.loads((BASE.parent / 'export.geojson').read_text(encoding='utf8'))
        aliases = {}
        for f in osm['features']:
            prop = f.get('properties', {})
            if prop.get('addr:housenumber') != '244' or prop.get('operator') != 'UAGRM' or prop.get('building') != 'university':
                continue
            coincidencias = [e for e in edificios if shape(e['geometry']).equals(shape(f['geometry']))]
            if len(coincidencias) == 1:
                aliases['M244'] = coincidencias[0]
        referencias, pendientes = [], []
        for r in origen:
            u = indices.get(r['unidad'])
            if not u or u['id'] in existentes:
                continue
            modulo = re.search(r'\bM\d+\b', r['ubicacion'])
            candidatos = [e for e in edificios if modulo and e['codigo'] == modulo.group()]
            if not candidatos and modulo and modulo.group() in aliases:
                candidatos = [aliases[modulo.group()]]
            if len(candidatos) != 1:
                pendientes.append({'carrera': u['codigo'], 'referencia': r['ubicacion'], 'motivo': 'Sin módulo identificado inequívocamente en las capas disponibles'})
                continue
            e = candidatos[0]
            # Un punto interior representa SOLO el edificio documental. No se
            # inserta como ambiente ni se afirma que allí esté la oficina exacta.
            punto = shape(e['geometry']).representative_point()
            referencias.append({'type': 'Feature', 'geometry': mapping(punto), 'properties': {
                'id': -u['id'], 'capa': 'ambiente', 'codigo': 'REF-' + u['codigo'],
                'nombre': u['nombre'], 'unidad_id': u['id'], 'unidad_codigo': u['codigo'], 'sede_id': e['sede_id'],
                'edificio_id': e['id'], 'edificio': e['codigo'], 'tipo': 'OFICINA',
                'grupo_id': 10, 'referencia_aproximada': True, 'verificado_en': None,
                'referencia': 'Referencia documental: ' + r['ubicacion'] + '. Punto interior del módulo; oficina exacta pendiente de levantamiento.',
                'fuente_pendiente': r['pendiente'], 'color': '#b56d17', 'icono': 'map-pin',
                'modulo_documental': modulo.group(),
                'fuente_edificio': 'export.geojson: relation/3366925, addr:housenumber=244; correspondencia geométrica exacta' if modulo.group() == 'M244' else 'Código de módulo en la capa de edificios',
            }})
        publico = {'type': 'FeatureCollection', 'origen': 'Referencias documentales de módulos, no GPS de oficinas', 'features': referencias}
        (BASE / 'web/public/datos/referencias-modulos.json').write_text(json.dumps(publico, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
        reporte = {'aplicado': aplicar, 'confirmacion_usuario': '2026-12-03', 'oficinas_revisadas': cambios, 'geometrias_conservadas': True, 'sin_poligono_contenedor': fuera, 'referencias_aproximadas': len(referencias), 'carreras_sin_modulo_identificable': pendientes, 'oficinas_nuevas_en_mapdir': 0}
        (BASE / 'salidas/revision-final' / ('referencias-final.json' if solo_referencias else 'resultado.json')).write_text(json.dumps(reporte, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
        print(json.dumps({'aplicado': aplicar, 'oficinas': len(cambios), 'vinculadas_a_edificio': sum(c['edificio_vinculado'] is not None for c in cambios), 'sin_poligono_contenedor': fuera, 'referencias_aproximadas': len(referencias), 'pendientes': len(pendientes)}, ensure_ascii=True))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    modo = parser.add_mutually_exclusive_group()
    modo.add_argument('--aplicar', action='store_true')
    modo.add_argument('--referencias', action='store_true', help='Regenerar solo referencias documentales, sin escrituras en MapDir')
    args = parser.parse_args()
    try:
        if args.referencias:
            from completar_referencias_oficinas import generar
            generar()
        else:
            ejecutar(args.aplicar, False)
    except Exception as error:
        print('REVISIÓN CANCELADA:', type(error).__name__)
        raise SystemExit(1) from None
