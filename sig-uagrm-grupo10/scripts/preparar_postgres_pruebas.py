"""Descarga binarios oficiales en salidas/ para pruebas aisladas, sin instalación global."""
from pathlib import Path
import hashlib
import shutil
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1] / 'salidas' / 'postgres-pruebas'
ROOT.mkdir(parents=True, exist_ok=True)
packages = [
    ('postgres.zip', 'https://get.enterprisedb.com/postgresql/postgresql-17.9-1-windows-x64-binaries.zip'),
    ('postgis.zip', 'https://download.osgeo.org/postgis/windows/pg17/postgis-bundle-pg17-3.7.0x64.zip'),
]
for name, url in packages:
    path = ROOT / name
    if not path.exists():
        print('Descargando', name, flush=True)
        temp = path.with_suffix('.partial')
        urllib.request.urlretrieve(url, temp)
        temp.replace(path)
    if name == 'postgis.zip':
        expected = urllib.request.urlopen(url + '.md5', timeout=30).read().decode().split()[0].lower()
        actual = hashlib.md5(path.read_bytes()).hexdigest()
        if expected != actual:
            raise SystemExit('El MD5 de la descarga PostGIS no coincide con el publicado.')
    print('Extrayendo', name, flush=True)
    with zipfile.ZipFile(path) as archive:
        bad = archive.testzip()
        if bad:
            raise SystemExit('Archivo ZIP corrupto: ' + bad)
        for member in archive.infolist():
            parts = Path(member.filename).parts
            start = next((i for i, part in enumerate(parts) if part in ('bin', 'lib', 'share')), None)
            if start is None or member.is_dir():
                continue
            target = ROOT / 'pgsql' / Path(*parts[start:])
            if not target.resolve().is_relative_to((ROOT / 'pgsql').resolve()):
                raise SystemExit('Ruta de extracción fuera del destino.')
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(member) as source, target.open('wb') as dest:
                shutil.copyfileobj(source, dest)
# El bundle OSGeo 3.7.0 carga libcurl pero no incluye estas dependencias de MinGW.
# Se copian, sin modificar la instalación de Git, cuando ya están disponibles localmente.
for name in ('libbrotlicommon.dll', 'libbrotlidec.dll', 'libnghttp2-14.dll'):
    target = ROOT / 'pgsql/bin' / name
    source = Path('C:/Program Files/Git/mingw64/bin') / name
    if not target.exists():
        if not source.exists():
            raise SystemExit('Falta dependencia de libcurl del bundle: ' + name)
        shutil.copyfile(source, target)
print('Listo:', ROOT / 'pgsql', flush=True)
