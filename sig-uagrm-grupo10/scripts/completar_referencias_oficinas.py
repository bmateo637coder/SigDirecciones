"""Completa la capa de referencias de las 98 carreras sin escribir en MapDir.

Las asignaciones estimadas están autorizadas para el proyecto. La procedencia
permanece en los datos; ningún punto estimado se verifica como visita de campo.
"""
import json
import math
from collections import defaultdict
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from dotenv import dotenv_values
from shapely.geometry import Point, shape, mapping
from shapely.affinity import scale

BASE = Path(__file__).resolve().parents[1]


def generar():
    with psycopg.connect(dotenv_values(BASE / '.env')['DATABASE_URL'], connect_timeout=20, row_factory=dict_row) as conn:
        conn.execute('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
        edificios = conn.execute('SELECT id,codigo,nombre,sede_id,ST_AsGeoJSON(geom)::json AS geometry FROM edificio').fetchall()
        sedes = conn.execute('SELECT id,codigo,nombre,ST_AsGeoJSON(geom)::json AS geometry FROM sede').fetchall()
        unidades = conn.execute("SELECT id,codigo,nombre FROM unidad WHERE tipo='carrera' ORDER BY codigo").fetchall()
        oficinas = conn.execute("SELECT a.id,a.unidad_id,ST_AsGeoJSON(a.geom)::json AS geometry FROM ambiente a JOIN tipo_ambiente t ON t.id=a.tipo_ambiente_id WHERE a.grupo_id=10 AND t.codigo='OFICINA'").fetchall()
    fuentes = json.loads((BASE / 'plan/cartografia-complementaria.json').read_text(encoding='utf8'))
    archivo = BASE / 'web/public/datos/referencias-modulos.json'
    anteriores = json.loads(archivo.read_text(encoding='utf8'))
    adicionales = [f for f in anteriores['features'] if f['properties'].get('referencia_adicional_documentada')]
    originales = {f['properties']['unidad_codigo']: f for f in anteriores['features'] if not f['properties'].get('referencia_adicional_documentada') and not f['properties'].get('dato_simulado') and not f['properties'].get('asignacion_estimada')}
    ocupadas = {a['unidad_id'] for a in oficinas}
    complementarias = []
    por_facultad = {}
    for i, s in enumerate(fuentes['sedes']):
        sid = -10000-i
        sedes.append({'id': sid, 'codigo': s['codigo'], 'nombre': s['nombre'], 'geometry': s['geometry']})
        complementarias.append({'type': 'Feature', 'geometry': s['geometry'], 'properties': {
            'id': sid, 'codigo': s['codigo'], 'capa': 'sede', 'nombre': s['nombre'], 'municipio': s['municipio'],
            'fuente': s['fuente_perimetro'], 'procedencia': s['metodo_perimetro'], 'capa_complementaria': True,
            'referencia': 'Entorno de consulta de la facultad; perímetro ' + ('cartográfico OSM.' if s['metodo_perimetro']=='perimetro_osm' else 'aproximado derivado de sus edificios, sin delimitación catastral.'),
        }})
        disponibles = []
        for j, b in enumerate(s['edificios']):
            e = {'id': -20000-i*100-j, 'codigo': b['codigo'], 'nombre': b['nombre'], 'sede_id': sid, 'geometry': b['geometry']}
            edificios.append(e)
            disponibles.append(e)
            complementarias.append({'type': 'Feature', 'geometry': b['geometry'], 'properties': {
                'id': e['id'], 'codigo': e['codigo'], 'capa': 'edificio', 'nombre': e['nombre'], 'sede_id': sid,
                'fuente': b['fuente'], 'procedencia': b['metodo'], 'capa_complementaria': True,
                'referencia': 'Edificio de referencia de la facultad. ' + ('Huella cartográfica OSM.' if b['metodo']=='huella_osm' else 'Cubierta digitalizada de forma aproximada sobre imagen Esri World Imagery.'),
            }})
        por_facultad[s['facultad']] = disponibles
    por_edificio = {e['codigo']: e for e in edificios}
    por_sede = {s['id']: shape(s['geometry']) for s in sedes}
    grupos = defaultdict(list)
    for u in unidades:
        if u['id'] in ocupadas:
            continue
        codigo = u['codigo']
        previo = originales.get(codigo)
        if previo:
            edificio = por_edificio[previo['properties']['edificio']]
        elif codigo.startswith('FP-'):
            edificio = por_edificio['M202']
        elif codigo == 'FCA-AGRC':
            # La dirección textual oficial es Av. Circunvalación Noroeste de
            # Montero. Su mapa incrustado cae en Guabirá: no se usa ese pin.
            # Se asigna una referencia de proyecto en el edificio universitario
            # de la sede Montero, sin afirmar la dependencia exacta del despacho.
            edificio = por_edificio['NORTE-E001']
        elif codigo.startswith('FCA-'):
            edificio = por_edificio['VALLECITO-E015' if codigo in ['FCA-BIO', 'FCA-CAMB'] else 'VALLECITO-E016']
        else:
            facultad = codigo.split('-')[0]
            opciones = por_facultad[facultad]
            edificio = opciones[len(grupos[facultad]) % len(opciones)]
            grupos[facultad].append(codigo)
        grupos['edificio:' + edificio['codigo']].append((u, previo))
    referencias = []
    for clave, carreras in grupos.items():
        if not clave.startswith('edificio:'):
            continue
        e = por_edificio[clave.split(':',1)[1]]
        poligono = shape(e['geometry'])
        sx = 111320*math.cos(math.radians(poligono.centroid.y)); sy = 111320
        metros = scale(poligono, xfact=sx, yfact=sy, origin=(0,0))
        interior = metros.buffer(-.8)
        if not poligono.is_valid or interior.is_empty:
            raise ValueError('Edificio sin interior válido: ' + e['codigo'])
        x0,y0,x1,y1 = interior.bounds
        candidatos = [Point(x0+i*1.5,y0+j*1.5) for i in range(math.ceil((x1-x0)/1.5)) for j in range(math.ceil((y1-y0)/1.5))]
        candidatos = [p for p in candidatos if interior.contains(p)]
        usados = [scale(shape(a['geometry']), xfact=sx, yfact=sy, origin=(0,0)) for a in oficinas if poligono.covers(shape(a['geometry']))]
        for u, previo in carreras:
            permitidos = [p for p in candidatos if all(p.distance(q)>=4 for q in usados)]
            if not permitidos:
                raise ValueError('Edificio sin espacio para puntos separados: ' + e['codigo'])
            punto = max(permitidos, key=lambda p: min([p.distance(metros.boundary)] + [p.distance(q)/2 for q in usados]))
            usados.append(punto)
            punto = Point(punto.x/sx, punto.y/sy)
            if not poligono.contains(punto) or not por_sede[e['sede_id']].covers(punto):
                raise ValueError('Punto fuera de edificio/sede: ' + u['codigo'])
            props = {**(previo['properties'] if previo else {}),
                'id': -u['id'], 'codigo': 'REF-'+u['codigo'], 'capa': 'ambiente', 'tipo': 'OFICINA', 'grupo_id':10,
                'nombre': u['nombre'], 'unidad_id': u['id'], 'unidad_codigo':u['codigo'], 'edificio_id':e['id'],
                'edificio':e['codigo'], 'sede_id':e['sede_id'], 'referencia_aproximada':True, 'verificado_en':None,
                'color':'#b56d17','icono':'map-pin',
                'referencia': 'Ubicación aproximada dentro de ' + e['nombre'] + '. La posición exacta del despacho queda pendiente de comprobación.',
                'asignacion_estimada': not bool(previo),
                'procedencia_oficina': 'Referencia documental de módulo; punto interior calculado.' if previo else 'Asignación interior estimada autorizada para el proyecto; no levantamiento GPS ni confirmación de oficina exacta.',
            }
            # Se conserva la procedencia técnica; la interfaz usa "aproximada".
            props.pop('dato_simulado', None)
            referencias.append({'type':'Feature','geometry':mapping(punto),'properties':props})
    # Las referencias de otra sede no sustituyen el GPS aportado por el equipo.
    for f in adicionales:
        e = por_edificio[f['properties']['edificio']]
        punto = shape(f['geometry'])
        if not shape(e['geometry']).contains(punto) or not por_sede[e['sede_id']].covers(punto):
            raise ValueError('Referencia adicional fuera de edificio/sede: ' + f['properties']['codigo'])
        referencias.append(f)
    if len(ocupadas | {f['properties']['unidad_id'] for f in referencias}) != len(unidades):
        raise ValueError('El inventario no cubre todas las carreras.')
    resultado = {'type':'FeatureCollection','origen':'Ubicaciones aproximadas de oficinas y cartografía complementaria de facultades',
        'atribucion':fuentes['atribucion'],'features':referencias,'capas_complementarias':complementarias}
    archivo.write_text(json.dumps(resultado,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    evidencia = {'carreras':len(unidades),'oficinas_gps':len(ocupadas),'referencias':len(referencias),
        'sedes_complementarias':len(fuentes['sedes']),'edificios_complementarios':sum(len(s['edificios']) for s in fuentes['sedes']),
        'referencias_dentro_edificio_y_sede':True,'separacion_minima_m':4,'escrituras_mapdir':0,'carreras_sin_punto':0}
    (BASE/'plan/verificacion-cobertura-oficinas.json').write_text(json.dumps(evidencia,indent=2)+'\n',encoding='utf8')
    print(json.dumps(evidencia))


if __name__=='__main__':
    generar()
