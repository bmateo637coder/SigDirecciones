// Área de trabajo para navegación y carga de datos; no representa un lindero catastral.
const CAMPUS={xmin:-63.202,ymin:-17.7785,xmax:-63.1925,ymax:-17.773};
function campusPoint(c){return Array.isArray(c)&&Number.isFinite(c[0])&&Number.isFinite(c[1])&&c[0]>=CAMPUS.xmin&&c[0]<=CAMPUS.xmax&&c[1]>=CAMPUS.ymin&&c[1]<=CAMPUS.ymax}
function campusFeature(f){function check(c){return typeof c?.[0]==='number'?campusPoint(c):Array.isArray(c)&&c.length>0&&c.every(check)}return !!f?.geometry&&check(f.geometry.coordinates)}
