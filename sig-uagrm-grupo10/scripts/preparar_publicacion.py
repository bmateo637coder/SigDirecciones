"""Valida y empaqueta solo web/dist para subir a Cloudflare Pages, sin publicar."""
from datetime import datetime, timezone
import base64
import hashlib
import json
import math
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'web/dist'
SALIDA = ROOT / 'salidas/publicacion'


def preparar():
    if not (DIST / 'index.html').is_file() or not (DIST / 'sw.js').is_file():
        raise RuntimeError('Ejecute npm run build en web/ antes de preparar la publicación.')
    archivos = sorted(p for p in DIST.rglob('*') if p.is_file())
    nombres = {p.relative_to(DIST).as_posix() for p in archivos}
    requeridos = {'index.html', 'manifest.webmanifest', 'sw.js', '_headers', 'icon-192.png', 'icon-512.png', 'datos/campus.json', 'datos/ubicaciones.json', 'datos/referencias-modulos.json'}
    if not requeridos <= nombres:
        raise RuntimeError(f'Faltan archivos de publicación: {sorted(requeridos - nombres)}')
    if len(archivos) > 20000:
        raise RuntimeError('Se supera el límite de 20000 archivos de Pages Free.')
    manifiesto = []
    for path in archivos:
        nombre = path.relative_to(DIST).as_posix()
        permitidos = requeridos | {'favicon.svg'}
        if nombre not in permitidos and not re.fullmatch(r'workbox-[a-f0-9]+\.js|assets/[A-Za-z0-9_.-]+\.(js|css|woff2?|svg|png|jpe?g|webp)', nombre):
            raise RuntimeError(f'Archivo no previsto en el paquete: {nombre}')
        if path.is_symlink() or path.resolve().is_relative_to(DIST.resolve()) is False:
            raise RuntimeError(f'Archivo fuera del build: {nombre}')
        if any(parte.startswith('.') or parte in ['node_modules', 'tests', 'docs'] for parte in Path(nombre).parts) or path.suffix in ['.map', '.sql', '.py', '.xlsx', '.docx', '.pdf']:
            raise RuntimeError(f'Archivo no publicable: {nombre}')
        contenido = path.read_bytes()
        if len(contenido) > 25 * 1024 * 1024:
            raise RuntimeError(f'Archivo mayor a 25 MiB: {nombre}')
        if path.suffix in ['.js', '.json', '.html', '.css']:
            texto = contenido.decode('utf8')
            if 'https://fase5.supabase.test' in texto or 'sb_publishable_solo_prueba_sin_cuenta' in texto:
                raise RuntimeError('El build contiene la configuración de pruebas de campo. Recompile con npm run release antes de publicar.')
            if re.search(r'sb_secret_[A-Za-z0-9_-]{16,}|postgres(?:ql)?://[^\s:]+:[^\s@]+@', texto):
                raise RuntimeError(f'Posible credencial privada en {nombre}; no se generó el paquete.')
            for token in re.findall(r'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+', texto):
                try:
                    payload = token.split('.')[1]
                    rol = json.loads(base64.urlsafe_b64decode(payload + '=' * (-len(payload) % 4))).get('role')
                except (ValueError, UnicodeDecodeError):
                    continue
                if rol == 'service_role':
                    raise RuntimeError(f'Clave service_role en {nombre}; no se generó el paquete.')
        manifiesto.append({'archivo': nombre, 'bytes': len(contenido), 'sha256': hashlib.sha256(contenido).hexdigest()})
    datos = json.loads((DIST / 'datos/campus.json').read_text(encoding='utf8'))
    if any(f['properties']['codigo'].startswith('PRUEBA-') for f in datos['features']):
        raise RuntimeError('La copia pública contiene puntos de prueba.')
    if sum(u.get('tipo') == 'carrera' for u in datos['unidades']) != 98:
        raise RuntimeError('La copia pública no conserva las 98 carreras.')
    referencias = json.loads((DIST / 'datos/referencias-modulos.json').read_text(encoding='utf8'))
    if referencias.get('type') != 'FeatureCollection' or not isinstance(referencias.get('features'), list):
        raise RuntimeError('El archivo de referencias no es una colección válida.')
    for f in referencias['features']:
        p, g = f.get('properties', {}), f.get('geometry', {})
        coords = g.get('coordinates', [])
        if (p.get('referencia_aproximada') is not True or p.get('verificado_en') is not None
                or not str(p.get('codigo', '')).startswith('REF-') or g.get('type') != 'Point'
                or len(coords) != 2 or not all(isinstance(v, (float, int)) and not isinstance(v, bool) and math.isfinite(v) for v in coords)
                or abs(coords[0]) > 180 or abs(coords[1]) > 90):
            raise RuntimeError('Una referencia aproximada tiene formato inválido o se presenta como GPS verificado.')
    complementarias = referencias.get('capas_complementarias', [])
    if not isinstance(complementarias, list):
        raise RuntimeError('Cartografía complementaria inválida.')
    claves = set()
    sedes = {f.get('properties', {}).get('id') for f in complementarias if f.get('properties', {}).get('capa') == 'sede'}
    def coordenadas_validas(coordenadas):
        if not isinstance(coordenadas, (list, tuple)) or not coordenadas:
            return False
        if isinstance(coordenadas[0], (float, int)):
            return len(coordenadas) == 2 and all(isinstance(v, (float, int)) and not isinstance(v, bool) and math.isfinite(v) for v in coordenadas) and abs(coordenadas[0]) <= 180 and abs(coordenadas[1]) <= 90
        return all(coordenadas_validas(c) for c in coordenadas)
    for f in complementarias:
        p, g = f.get('properties', {}), f.get('geometry', {})
        clave = (p.get('capa'), p.get('codigo'))
        if (p.get('capa') not in ['sede', 'edificio'] or not isinstance(p.get('id'), int) or p['id'] >= 0
                or clave in claves or not p.get('codigo') or p.get('capa_complementaria') is not True
                or g.get('type') not in ['Polygon', 'MultiPolygon'] or not coordenadas_validas(g.get('coordinates'))
                or (p.get('capa') == 'edificio' and p.get('sede_id') not in sedes)):
            raise RuntimeError('Cartografía complementaria inválida o con vínculos incorrectos.')
        claves.add(clave)
    SALIDA.mkdir(parents=True, exist_ok=True)
    destino = SALIDA / 'sig-uagrm-grupo10.zip'
    with zipfile.ZipFile(destino, 'w', compression=zipfile.ZIP_DEFLATED) as paquete:
        for path in archivos:
            paquete.write(path, path.relative_to(DIST).as_posix())
    evidencia = {'generado_en': datetime.now(timezone.utc).isoformat(), 'archivos': manifiesto, 'total_bytes': sum(a['bytes'] for a in manifiesto), 'zip': destino.name, 'zip_sha256': hashlib.sha256(destino.read_bytes()).hexdigest(), 'publicado': False}
    (SALIDA / 'manifiesto.json').write_text(json.dumps(evidencia, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f'Paquete listo: {destino}\n{len(archivos)} archivos; {evidencia["total_bytes"]} bytes sin comprimir. No se publicó.')
    return evidencia


if __name__ == '__main__':
    preparar()
