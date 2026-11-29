import json,pathlib,datetime
root=pathlib.Path(__file__).resolve().parents[1]
records=json.loads((root/'dist/directorio.json').read_text(encoding='utf8'))
research=json.loads((root/'research/official_maps.json').read_text(encoding='utf8'))
byurl={r['url']:r for r in research}
features=[]
for r in records:
    own=byurl.get(r['Web'],{})
    faculty=byurl.get('https://www.uagrm.edu.bo/facultades/'+r['Facultad'].lower(),{})
    kind='MAPA DE LA CARRERA'; source=own
    if not source.get('maps'):
        source=faculty;kind='REFERENCIA DE FACULTAD'
    if not source.get('maps'):
        other=next(x for x in records if x['Facultad']==r['Facultad'] and byurl.get(x['Web'],{}).get('maps'))
        source=byurl[other['Web']];kind='REFERENCIA COMPARTIDA DE FACULTAD'
    m=source['maps'][0]
    features.append({'type':'Feature','geometry':{'type':'Point','coordinates':m['coordinates']},'properties':{
        'CODIGO':r['Código (unidad)'],'NOMBRE':r['Carrera'],'FACULTAD':r['Facultad'],
        'ORIGEN':'Mapa publicado en portal oficial UAGRM','NIVEL':kind,
        'ESTADO':'REFERENCIA CARTOGRAFICA; OFICINA SIN VALIDAR EN CAMPO',
        'FUENTE':source['url'],'MAPA_URL':m['embed'],'FECHA':'2026-11-27',
        'NOTA':'Coordenadas del encuadre del mapa oficial; no equivalen a un levantamiento de la puerta de la oficina.'}})
data={'type':'FeatureCollection','features':features}
(root/'dist/ubicaciones.geojson').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf8')
from collections import Counter
print(len(features),dict(Counter(f['properties']['NIVEL'] for f in features)))
