"""Genera entrega cartográfica nativa SHP para ArcMap 10.x."""
import pathlib,json,shapefile,csv,zipfile
root=pathlib.Path(__file__).resolve().parents[1]
dest=root/'entrega_arcmap';dest.mkdir(exist_ok=True)
data=json.loads((root/'dist/ubicaciones.geojson').read_text(encoding='utf8'))
records={r['Código (unidad)']:r for r in json.loads((root/'dist/directorio.json').read_text(encoding='utf8'))}
fields=[('CODIGO',40),('NOMBRE',120),('FACULTAD',30),('NIVEL',60),('ESTADO',100),('FUENTE',254),('RESPONSABL',150),('DIRECCION',254)]
with shapefile.Writer(str(dest/'direcciones_uagrm'),shapeType=shapefile.POINT,encoding='utf-8') as w:
    for name,size in fields:w.field(name,'C',size=size)
    for f in data['features']:
        p=f['properties'];r=records[p['CODIGO']]
        p={**p,'RESPONSABL':r['Director(a) de carrera'] or '', 'DIRECCION':r['Ubicación de la dirección'] or ''}
        w.point(*f['geometry']['coordinates']);w.record(*[p.get(n,'') for n,_ in fields])
(dest/'direcciones_uagrm.prj').write_text('GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]',encoding='ascii')
(dest/'direcciones_uagrm.cpg').write_text('UTF-8',encoding='ascii')
with (dest/'direcciones_uagrm.csv').open('w',encoding='utf-8-sig',newline='') as file:
    keys=[n for n,_ in fields]+['LONGITUD','LATITUD']
    writer=csv.DictWriter(file,fieldnames=keys);writer.writeheader()
    for f in data['features']:
        p=f['properties'];r=records[p['CODIGO']]
        writer.writerow({**{n:p.get(n,'') for n,_ in fields},'RESPONSABL':r['Director(a) de carrera'] or '', 'DIRECCION':r['Ubicación de la dirección'] or '', 'LONGITUD':f['geometry']['coordinates'][0],'LATITUD':f['geometry']['coordinates'][1]})
(dest/'LEEME.txt').write_text('UAGRM - Grupo 10 - Direcciones de carrera\nReferencias de Ciudad Universitaria, Santa Cruz, WGS84. Fecha de consulta: 27/11/2026.\n\nAbrir ArcMap > Add Data > direcciones_uagrm.shp. Mantener juntos los archivos SHP, SHX, DBF, PRJ y CPG.\nUsar simbologia por categorias en el campo NIVEL y etiquetas CODIGO.\nDiseno de impresion: agregar titulo, leyenda, norte, escala y sistema de referencia.\n\nIMPORTANTE: Los puntos provienen de mapas publicados en las paginas oficiales de carreras y facultades. Se excluyen sedes provinciales y otros campus. No representan puertas de oficinas verificadas en campo. FUENTE conserva la pagina oficial de respaldo. Revisar DIRECCION para modulo/piso. No se inventaron coordenadas individuales ni se desplazaron puntos para separarlos.\n\nLos responsables se conservaron de la planilla proporcionada y no se verificaron como autoridades actuales.\n',encoding='utf8')
with zipfile.ZipFile(root/'dist/entrega-arcmap.zip','w',zipfile.ZIP_DEFLATED) as z:
    for file in dest.iterdir():z.write(file,file.name)
reader=shapefile.Reader(str(dest/'direcciones_uagrm.shp'),encoding='utf8');assert len(reader)==len(data['features'])
assert len({r[0] for r in reader.records()})==len(data['features'])
print('SHP del campus validado; ZIP listo para ArcMap.')
