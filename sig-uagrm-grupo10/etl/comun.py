"""Lectura sin cambios a originales y conversiones estrictas del modelo."""
from collections import Counter
import csv
from datetime import date, datetime
import json
from pathlib import Path
import re

import geopandas as gpd
import pandas as pd
from shapely import force_2d, set_srid, to_wkb
from shapely.geometry import MultiPolygon
from shapely.validation import explain_validity

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT / 'datos/shapefiles_base_osm'
CODIGO = re.compile(r'^[A-Z0-9]+(-[A-Z0-9]+)*$')


def limpio(value):
    if isinstance(value, (list, tuple)):
        return value
    if value is None or pd.isna(value):
        return None
    if isinstance(value, str):
        return value.strip() or None
    return value


def booleano(value):
    value = limpio(value)
    if value is None or isinstance(value, bool):
        return value
    if value == 'S':
        return True
    if value == 'N':
        return False
    raise ValueError('Booleano inválido: se espera S, N o vacío')


def entero(value):
    value = limpio(value)
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError('Un booleano no es un entero')
    number = float(value)
    if not number.is_integer():
        raise ValueError('Se espera un entero sin decimales')
    return int(number)


def fecha(value):
    value = limpio(value)
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.fromisoformat(str(value))


def lista(value):
    value = limpio(value)
    if value is None:
        return []
    if isinstance(value, (list, tuple)):
        if not all(isinstance(x, str) for x in value):
            raise ValueError('Las listas solo admiten texto')
        return list(value)
    if not isinstance(value, str):
        raise ValueError('Lista inválida')
    if not value.startswith('{'):
        return [x.strip() for x in value.split(';') if x.strip()]
    if not value.endswith('}'):
        raise ValueError('Arreglo PostgreSQL sin cierre')
    content = value[1:-1]
    if not content:
        return []
    result, token, quoted, escaped, was_quoted = [], [], False, False, False
    for char in content + ',':
        if escaped:
            token.append(char)
            escaped = False
        elif char == '\\':
            escaped = True
        elif char == '"':
            quoted = not quoted
            was_quoted = True
        elif char == ',' and not quoted:
            item = ''.join(token) if was_quoted else ''.join(token).strip()
            if not was_quoted and (not item or item.upper() == 'NULL'):
                raise ValueError('Elemento vacío/NULL no permitido en arreglo')
            result.append(item)
            token, was_quoted = [], False
        elif char in '{}' and not quoted:
            raise ValueError('No se admiten arreglos anidados')
        else:
            token.append(char)
    if quoted or escaped:
        raise ValueError('Comillas o escape incompleto en arreglo')
    return result


def leer(path):
    path = Path(path).resolve()
    warnings = []
    if path.suffix.lower() == '.csv':
        with path.open(encoding='utf-8-sig', newline='') as stream:
            sample = stream.read(8192)
            stream.seek(0)
            dialect = csv.Sniffer().sniff(sample, delimiters=',;\t')
            records = list(csv.DictReader(stream, dialect=dialect))
    else:
        frame = gpd.read_file(path, engine='pyogrio')
        if frame.crs is None:
            raise ValueError('La capa no declara CRS; no se asigna uno supuesto')
        if frame.crs.to_epsg() != 4326:
            warnings.append(f'CRS convertido de {frame.crs} a EPSG:4326')
            frame = frame.to_crs(4326)
        records = frame.to_dict('records')
    rows = [{str(k).upper(): limpio(v) if k != 'geometry' else v for k, v in row.items()} for row in records]
    repeated = {code for code, n in Counter(row.get('CODIGO') for row in rows).items() if code and n > 1}
    return rows, repeated, warnings


def geometria(value, capa):
    if value is None or value.is_empty:
        raise ValueError('Geometría obligatoria vacía')
    if value.has_z:
        raise ValueError('Se requiere geometría 2D; revisar altura antes de importar')
    if not value.is_valid:
        raise ValueError('Geometría inválida: ' + explain_validity(value))
    expected = {'sede': 'MultiPolygon', 'edificio': 'MultiPolygon', 'area': 'MultiPolygon',
                'ambiente': 'Point', 'punto_interes': 'Point', 'via': 'LineString'}[capa]
    if expected == 'MultiPolygon' and value.geom_type == 'Polygon':
        value = MultiPolygon([value])
    if value.geom_type != expected:
        raise ValueError(f'Geometría {value.geom_type}; se requiere {expected}')
    x1, y1, x2, y2 = value.bounds
    if not (-180 <= x1 <= x2 <= 180 and -90 <= y1 <= y2 <= 90):
        raise ValueError('Coordenadas fuera de EPSG:4326')
    return to_wkb(set_srid(force_2d(value), 4326), include_srid=True).hex()


def escribir_reporte(path, report):
    path = Path(path).resolve()
    if any(path.is_relative_to(ROOT / folder) for folder in ('datos', 'docs')):
        raise ValueError('El reporte no puede sobrescribir datos/ ni docs/')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str), encoding='utf8')
