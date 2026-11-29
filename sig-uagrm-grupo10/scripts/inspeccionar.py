"""Inventario de Fase 0. Solo escribe en plan/, nunca en docs/ o datos/."""
from __future__ import annotations

import csv
import hashlib
import json
from pathlib import Path
import re
import sys
import warnings
from collections import Counter, defaultdict

import shapefile

ROOT = Path(__file__).resolve().parents[1]


def csv_rows(path: Path) -> tuple[list[str], list[dict]]:
    with path.open(encoding='utf-8-sig', newline='') as file:
        sample = file.read(8192)
        file.seek(0)
        reader = csv.DictReader(file, dialect=csv.Sniffer().sniff(sample, delimiters=',;\t'))
        return reader.fieldnames or [], list(reader)


def main() -> None:
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf8')
    plan = ROOT / 'plan'
    plan.mkdir(exist_ok=True)
    paths = sorted(path for folder in ['docs', 'datos'] for path in (ROOT / folder).rglob('*') if path.is_file())
    hashes = {path.relative_to(ROOT).as_posix(): hashlib.sha256(path.read_bytes()).hexdigest() for path in paths}
    snapshot = plan / 'insumos.sha256.json'
    if snapshot.exists():
        baseline = json.loads(snapshot.read_text(encoding='utf8'))
        changed = [key for key in baseline.keys() | hashes.keys() if baseline.get(key) != hashes.get(key)]
        if changed:
            raise SystemExit('Cambios en insumos respecto de la revisión anterior: ' + ', '.join(changed))
    else:
        snapshot.write_text(json.dumps(hashes, ensure_ascii=False, indent=2), encoding='utf8')

    report: dict = {'fase': 0, 'fecha_revision': '2026-11-27', 'capas': {}, 'csv': {}, 'avisos': []}
    shape_rows: dict[str, list[dict]] = {}
    for path in sorted((ROOT / 'datos/shapefiles_base_osm').glob('*.shp')):
        with warnings.catch_warnings():
            warnings.simplefilter('ignore', UserWarning)
            with shapefile.Reader(str(path), encoding='utf_8') as reader:
                fields = [field[0] for field in reader.fields[1:]]
                rows = [dict(zip(fields, record)) for record in reader.records()]
                shape_rows[path.stem] = rows
                codes = [str(row.get('CODIGO') or '') for row in rows]
                counts = Counter(code for code in codes if code)
                report['capas'][path.stem] = {
                    'filas': len(reader), 'geometria': reader.shapeTypeName,
                    'extension_wgs84': list(reader.bbox),
                    'campos': fields,
                    'codigos_vacios': sum(not code for code in codes),
                    'codigos_duplicados': sorted(code for code, count in counts.items() if count > 1),
                    'sedes': dict(Counter(row.get('SEDE', row.get('CODIGO', '')) for row in rows)),
                    'tipos': dict(Counter(row.get('TIPO', '') for row in rows)) if 'TIPO' in fields else {},
                    'verificados': sum(bool(row.get('VERIFICADO')) for row in rows),
                    'prj': path.with_suffix('.prj').read_text(encoding='utf8').strip(),
                }
                if path.stem == 'via':
                    adjacency: dict[tuple, set] = defaultdict(set)
                    multipart = 0
                    for shape in reader.shapes():
                        multipart += len(shape.parts) > 1
                        starts = list(shape.parts) + [len(shape.points)]
                        for start, end in zip(starts, starts[1:]):
                            a, b = tuple(shape.points[start]), tuple(shape.points[end - 1])
                            adjacency[a].add(b)
                            adjacency[b].add(a)
                    unvisited = set(adjacency)
                    sizes = []
                    while unvisited:
                        pending = [unvisited.pop()]
                        size = 0
                        while pending:
                            node = pending.pop()
                            size += 1
                            for neighbor in adjacency[node]:
                                if neighbor in unvisited:
                                    unvisited.remove(neighbor)
                                    pending.append(neighbor)
                        sizes.append(size)
                    report['red_preliminar'] = {
                        'nodos_por_extremos_exactos': len(adjacency),
                        'componentes': len(sizes), 'tamanos_componentes': sorted(sizes, reverse=True),
                        'vias_multipartes': multipart,
                        'nota': 'Inspección por extremos exactos; no demuestra conectividad completa ni valida cruces, snapping o accesibilidad.'
                    }

    csv_data: dict[str, list[dict]] = {}
    for path in sorted((ROOT / 'datos/unidad').glob('*.csv')):
        fields, rows = csv_rows(path)
        csv_data[path.stem] = rows
        report['csv'][path.name] = {'filas': len(rows), 'campos': fields}
    faculties = {row['CODIGO'] for row in csv_data['facultades']}
    careers = csv_data['unidad_carreras_grupo10']
    locations = csv_data['ubicacion_direcciones']
    buildings = {row['CODIGO'] for row in shape_rows['edificio']}
    referenced = {code for row in locations for code in re.findall(r'\bM\d+\b', row['UBICACION'])}
    report['directorio'] = {
        'facultades': len(faculties), 'carreras': len(careers),
        'por_facultad': dict(Counter(row['CODIGO'].split('-')[0] for row in careers)),
        'sin_responsable': [row['CODIGO'] for row in careers if not row['RESPONSABL'].strip()],
        'padres_no_encontrados': [row['CODIGO'] for row in careers if row['CODIGO'].split('-')[0] not in faculties],
        'codigos_fuera_de_formato': [row['CODIGO'] for row in careers if not re.fullmatch(r'[A-Z0-9]+(?:-[A-Z0-9]+)*', row['CODIGO'])],
        'modulos_referidos_no_en_shp': sorted(referenced - buildings),
        'ubicaciones_marcadas_pendientes': sum(row['PENDIENTE'].upper() == 'S' for row in locations),
    }
    report['avisos'] = [
        'No se entregó ambiente.shp: las 98 carreras son unidades sin geometría de oficina.',
        'ambiente_referencia.shp tiene 17 CODIGO vacíos: excluir de la importación de ambientes reales.',
        'PENDIENTE=N en ubicación textual no equivale a coordenada ni a verificación en campo.',
        'AREA_M2 y LONG_M se ignoran en ETL; la base recalculará las medidas.',
        'PISOS, USO, ASCENSOR, GRUPO y VERIFICADO contienen valores por completar; no sustituirlos por datos supuestos.',
        'Las vías no tienen relevamiento de toda la infraestructura de emergencia: no inventar extintores o centros médicos.',
        'DIRCAR es una propuesta de sigla, no un código confirmado por Rectorado (2).',
    ]
    output = plan / 'inspeccion.json'
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2, default=str), encoding='utf8')
    print('Insumos preservados:', len(hashes), 'archivos; SHA-256 coincide con la revisión inicial.')
    for name, item in report['capas'].items():
        print(f"{name}: {item['filas']} {item['geometria']}; códigos vacíos={item['codigos_vacios']}; duplicados={len(item['codigos_duplicados'])}")
    print('Directorio:', json.dumps(report['directorio'], ensure_ascii=False))
    print('Red preliminar:', json.dumps(report['red_preliminar'], ensure_ascii=False))
    print('Reporte:', output)


if __name__ == '__main__':
    main()
