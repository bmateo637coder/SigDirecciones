"""Genera referencias de prueba autorizadas; MapDir se consulta sin escrituras.

La asignación carrera/edificio es simulada, no evidencia de una oficina real.
Solo usa edificios de facultades identificadas en la cartografía y fuentes.
"""
import json
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from dotenv import dotenv_values
from shapely.geometry import Point, shape, mapping

BASE = Path(__file__).resolve().parents[1]
ASIGNACIONES = {
    'FP-AGM': ('M202', 'https://www.uagrm.edu.bo/carreras/fp-cia'),
    'FP-ELN': ('M202', 'https://www.uagrm.edu.bo/facultades/fp'),
    'FCA-BIO': ('VALLECITO-E015', 'https://www.uagrm.edu.bo/facultades/fca'),
    'FCA-CAMB': ('VALLECITO-E015', 'https://www.uagrm.edu.bo/facultades/fca'),
    'FCA-AGR': ('VALLECITO-E016', 'https://www.uagrm.edu.bo/facultades/fca'),
    'FCA-FOR': ('VALLECITO-E016', 'https://www.uagrm.edu.bo/facultades/fca'),
}


def generar():
    env = dotenv_values(BASE / '.env')
    with psycopg.connect(env['DATABASE_URL'], connect_timeout=20, row_factory=dict_row) as conn:
        conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
        edificios = conn.execute('SELECT id,codigo,nombre,sede_id,ST_AsGeoJSON(geom)::json AS geometry FROM edificio').fetchall()
        unidades = conn.execute("SELECT id,codigo,nombre FROM unidad WHERE tipo='carrera'").fetchall()
        ocupadas = {r['unidad_id'] for r in conn.execute('SELECT unidad_id FROM ambiente WHERE grupo_id=10').fetchall()}
        sedes = conn.execute('SELECT id,ST_AsGeoJSON(geom)::json AS geometry FROM sede').fetchall()
    por_codigo = {e['codigo']: e for e in edificios}
    por_unidad = {u['codigo']: u for u in unidades}
    por_sede = {s['id']: shape(s['geometry']) for s in sedes}
    archivo = BASE / 'web/public/datos/referencias-modulos.json'
    datos = json.loads(archivo.read_text(encoding='utf8'))
    datos['features'] = [f for f in datos['features'] if not f['properties'].get('dato_simulado')]
    usados = []
    nuevos = []
    for codigo, (modulo, fuente) in ASIGNACIONES.items():
        e, u = por_codigo[modulo], por_unidad[codigo]
        if u['id'] in ocupadas:
            continue
        poligono = shape(e['geometry'])
        if not poligono.is_valid or poligono.is_empty:
            raise ValueError('Edificio inválido: ' + modulo)
        # Puntos interiores separados y reproducibles, nunca sobre patios/huecos.
        x0, y0, x1, y1 = poligono.bounds
        candidatos = [Point(x0 + (x1-x0)*i/20, y0 + (y1-y0)*j/20) for i in range(1, 20) for j in range(1, 20)]
        candidatos = [p for p in candidatos if poligono.contains(p) and por_sede[e['sede_id']].covers(p) and all(p.distance(q) > .00003 for q in usados)]
        if not candidatos:
            raise ValueError('Sin espacio interior separado: ' + modulo)
        punto = max(candidatos, key=lambda p: p.distance(poligono.boundary))
        usados.append(punto)
        nuevos.append({'type': 'Feature', 'geometry': mapping(punto), 'properties': {
            'id': -u['id'], 'capa': 'ambiente', 'codigo': 'REF-' + codigo,
            'nombre': u['nombre'], 'unidad_id': u['id'], 'unidad_codigo': codigo,
            'sede_id': e['sede_id'], 'edificio_id': e['id'], 'edificio': modulo,
            'tipo': 'OFICINA', 'grupo_id': 10, 'referencia_aproximada': True,
            'dato_simulado': True, 'verificado_en': None, 'fuente_pendiente': True,
            'color': '#b56d17', 'icono': 'map-pin', 'modulo_documental': None,
            'referencia': 'UBICACIÓN SIMULADA PARA PRUEBAS. Punto inventado dentro de un edificio de la facultad. La asignación de esta carrera a este edificio no está comprobada; no es GPS de una oficina real.',
            'fuente_facultad': fuente,
            'fuente_edificio': 'Edificio de la facultad identificado en cartografía; asignación de oficina ficticia autorizada por el usuario. No sustituye la referencia documental M219 de Agrimensura/Electrónica.',
        }})
    datos['features'].extend(nuevos)
    datos['origen'] = 'Referencias documentales y puntos simulados para pruebas, nunca GPS verificado de oficinas'
    archivo.write_text(json.dumps(datos, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(json.dumps({'simuladas': len(nuevos), 'total_referencias': len(datos['features']), 'escrituras_mapdir': 0}))


if __name__ == '__main__':
    generar()
