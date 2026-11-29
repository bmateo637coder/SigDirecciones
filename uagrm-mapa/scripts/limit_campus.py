from pathlib import Path
import json,shutil
root=Path(__file__).resolve().parents[1]
original=root/'research/directorio-completo.json'
if not original.exists():shutil.copyfile(root/'dist/directorio.json',original)
records=json.loads(original.read_text(encoding='utf8'))
data=json.loads((root/'dist/ubicaciones.geojson').read_text(encoding='utf8'))
# Área de trabajo de Ciudad Universitaria; no es un deslinde catastral.
extent={'xmin':-63.202,'ymin':-17.7785,'xmax':-63.1925,'ymax':-17.773}
inside=lambda c:extent['xmin']<=c[0]<=extent['xmax'] and extent['ymin']<=c[1]<=extent['ymax']
features=[f for f in data['features'] if inside(f['geometry']['coordinates'])]
codes={f['properties']['CODIGO'] for f in features}
subset=[r for r in records if r['Código (unidad)'] in codes]
(root/'dist/directorio.json').write_text(json.dumps(subset,ensure_ascii=False,indent=2),encoding='utf8')
(root/'dist/ubicaciones.geojson').write_text(json.dumps({'type':'FeatureCollection','features':features},ensure_ascii=False,indent=2),encoding='utf8')
(root/'dist/campus.json').write_text(json.dumps(extent),encoding='utf8')
print('Ciudad Universitaria:',len(subset),'carreras; excluidas:',len(records)-len(subset))
for name in ['app.js','arcgis-map.js','capture.js','index.html']:
 p=root/'dist'/name;s=p.read_text(encoding='utf8')
 if name=='index.html':
  if 'src="campus.js"' not in s:s=s.replace('<script src="arcgis-map.js">','<script src="campus.js"></script><script src="arcgis-map.js">')
  s=s.replace('SISTEMAS DE INFORMACIÓN GEOGRÁFICA · GRUPO 10','CIUDAD UNIVERSITARIA · SANTA CRUZ · GRUPO 10')
  s=s.replace('Mapa de infraestructura','Ciudad Universitaria UAGRM').replace('Ver todas','Ver campus')
  s=s.replace('Explora las carreras, consulta sus responsables y localiza sus oficinas.','Direcciones de carrera de la Ciudad Universitaria de Santa Cruz. Consulta sus responsables y referencias de ubicación.')
  s=s.replace('Las 98 carreras tienen referencias cartográficas del portal UAGRM: 84 de la página de carrera, 12 de facultad y 2 compartidas.',f'Las {len(subset)} carreras incluidas pertenecen al área de trabajo de la Ciudad Universitaria de Santa Cruz. Se excluyen facultades provinciales y otros campus. Las referencias provienen del portal UAGRM.')
  s=s.replace('98 referencias)',f'{len(subset)} referencias)')
 if name=='app.js':
  s=s.replace("coords(f.geometry.coordinates)}return data}","coords(f.geometry.coordinates);if(!campusFeature(f))throw Error('La capa contiene ubicaciones fuera de la Ciudad Universitaria. Carga solo datos del campus.')}return data}")
  s=s.replace('data:validate(x.data)',"data:validate({...x.data,features:x.data.features.filter(campusFeature)})")
  s=s.replace("navigator.geolocation.getCurrentPosition(p=>{if(start.location)","navigator.geolocation.getCurrentPosition(p=>{if(!campusPoint([p.coords.longitude,p.coords.latitude])){message('Tu ubicación está fuera de la Ciudad Universitaria. El mapa permanece en el campus.');return}if(start.location)")
 if name=='arcgis-map.js':
  s=s.replace('constraints:{snapToZoom:false}',"constraints:{snapToZoom:false,minZoom:15,maxZoom:22,geometry:new g.Polygon({rings:[[[-63.202,-17.7785],[-63.202,-17.773],[-63.1925,-17.773],[-63.1925,-17.7785],[-63.202,-17.7785]]],spatialReference:{wkid:4326}})}")
  s=s.replace('function addArcGISFeature(feature,item){','function addArcGISFeature(feature,item){if(!campusFeature(feature))return;')
 if name=='capture.js':
  s=s.replace("const code=captureRecord['Código (unidad)'];", "if(!campusPoint([lon,lat])){message('Registra una ubicación dentro de la Ciudad Universitaria.');return}const code=captureRecord['Código (unidad)'];")
  s=s.replace('98 referencias)',f'{len(subset)} referencias)')
 p.write_text(s,encoding='utf8')
