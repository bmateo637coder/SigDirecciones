"""Copia las referencias textuales por código; no crea geometrías ni columnas SQL."""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def exportar():
    with (ROOT / 'datos/unidad/ubicacion_direcciones.csv').open(encoding='utf-8-sig', newline='') as stream:
        rows = [{'unidad': r['UNIDAD'], 'ubicacion': r['UBICACION'], 'pendiente': r['PENDIENTE'] == 'S'} for r in csv.DictReader(stream)]
    assert len(rows) == len({r['unidad'] for r in rows}) == 98
    target = ROOT / 'web/public/datos/ubicaciones.json'
    target.write_text(json.dumps({'origen': 'ubicacion_direcciones.csv entregado, referencia textual sin coordenadas', 'ubicaciones': rows}, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    return len(rows)


if __name__ == '__main__':
    print('Referencias textuales exportadas:', exportar())
