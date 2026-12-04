"""Audita sedes, edificios y oficinas con SQL exclusivamente de lectura.

Guarda la instantánea en salidas/ (ignorada por Git). No ejecuta migraciones,
seed ni actualizaciones. Tampoco regenera la capa de referencias.
"""
import json
from collections import Counter
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from dotenv import dotenv_values
from shapely.geometry import shape

BASE = Path(__file__).resolve().parents[1]


def auditar():
    with psycopg.connect(dotenv_values(BASE / '.env')['DATABASE_URL'], connect_timeout=20, row_factory=dict_row) as conn:
        conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
        sedes = conn.execute('SELECT id,codigo,nombre,ST_AsGeoJSON(geom)::json AS geometry FROM sede ORDER BY codigo').fetchall()
        edificios = conn.execute('SELECT id,codigo,nombre,sede_id,ST_AsGeoJSON(geom)::json AS geometry FROM edificio ORDER BY codigo').fetchall()
        unidades = conn.execute('SELECT id,codigo,nombre,tipo,padre_id FROM unidad ORDER BY codigo').fetchall()
        oficinas = conn.execute("""SELECT a.id,a.codigo,a.unidad_id,a.sede_id,a.edificio_id,a.verificado_en,
            ST_AsGeoJSON(a.geom)::json AS geometry FROM ambiente a
            JOIN tipo_ambiente t ON t.id=a.tipo_ambiente_id
            WHERE a.grupo_id=10 AND t.codigo='OFICINA' ORDER BY a.codigo""").fetchall()
    salida = BASE / 'salidas/revision-campus'
    salida.mkdir(parents=True, exist_ok=True)
    instantanea = {'sedes': sedes, 'edificios': edificios, 'unidades': unidades, 'oficinas': oficinas}
    (salida / 'instantanea.json').write_text(json.dumps(instantanea, ensure_ascii=False, indent=2, default=str), encoding='utf8')
    sidx, eidx, uidx = ({r['id']: r for r in filas} for filas in [sedes, edificios, unidades])
    referencias = {r['unidad']: r['ubicacion'] for r in json.loads((BASE / 'web/public/datos/ubicaciones.json').read_text(encoding='utf8'))['ubicaciones']}
    archivo_anterior = BASE / 'salidas/revision-final/estado-inicial.json'
    anterior = json.loads(archivo_anterior.read_text(encoding='utf8')) if archivo_anterior.exists() else {'oficinas': []}
    originales = {r['id']: r['geometry'] for r in anterior['oficinas']}
    detalle = []
    for a in oficinas:
        punto = shape(a['geometry'])
        cubren = [s['codigo'] for s in sedes if shape(s['geometry']).covers(punto)]
        bloque = eidx.get(a['edificio_id'])
        u = uidx.get(a['unidad_id'], {})
        detalle.append({'carrera': u.get('codigo'), 'sede': sidx[a['sede_id']]['codigo'],
            'sedes_geometricas': cubren, 'edificio': bloque['codigo'] if bloque else None,
            'referencia_documental': referencias.get(u.get('codigo')),
            'gps_original_conservado': a['geometry'] == originales[a['id']] if a['id'] in originales else None,
            'verificado_en': str(a['verificado_en']) if a['verificado_en'] else None})
    resumen = {'oficinas': len(oficinas), 'por_sede': dict(Counter(d['sede'] for d in detalle)),
        'instantanea_comparacion_disponible': archivo_anterior.exists(),
        'gps_originales_conservados': sum(d['gps_original_conservado'] is True for d in detalle),
        'oficinas_sin_comparacion': sum(d['gps_original_conservado'] is None for d in detalle),
        'sede_incompatible_con_punto': [d['carrera'] for d in detalle if d['sede'] not in d['sedes_geometricas']],
        'detalle': detalle, 'escrituras_mapdir': 0}
    (salida / 'auditoria.json').write_text(json.dumps(resumen, ensure_ascii=False, indent=2), encoding='utf8')
    print(json.dumps(resumen, ensure_ascii=True))


if __name__ == '__main__':
    try:
        auditar()
    except Exception as error:
        print('AUDITORIA CANCELADA:', type(error).__name__)
        raise SystemExit(1) from None
