"""Exporta las geometrías originales rechazadas a una copia SHP para revisar en ArcMap."""
import argparse
import json
from pathlib import Path
import sys
import shutil

import shapefile

if __package__ in (None, ''):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from etl.comun import ROOT, BASE


def exportar(report_path, output):
    output = Path(output).resolve()
    if any(output.is_relative_to(ROOT / folder) for folder in ('docs', 'datos')):
        raise ValueError('No se pueden exportar copias dentro de docs/ ni datos/')
    report = json.loads(Path(report_path).read_text(encoding='utf8'))
    output.mkdir(parents=True, exist_ok=True)
    exported = []
    for item in report['archivos']:
        # Solo geometrías de las capas base inmutables y rutas predeterminadas.
        capa = item['capa']
        if capa not in ('sede', 'edificio', 'area', 'via', 'punto_interes') or not item['rechazados']:
            continue
        source = (ROOT / item['archivo']).resolve()
        if source != BASE / f'{capa}.shp':
            continue
        codes = {r['codigo'] for r in item['rechazados']}
        target = output / f'{capa}.shp'
        count = 0
        with shapefile.Reader(str(source), encoding='utf_8') as reader:
            fields = reader.fields[1:]
            code_index = [field[0] for field in fields].index('CODIGO')
            with shapefile.Writer(str(target), shapeType=reader.shapeType, encoding='utf_8') as writer:
                writer.fields = fields
                for record in reader.iterShapeRecords():
                    if record.record[code_index] in codes:
                        writer.shape(record.shape)
                        writer.record(*record.record)
                        count += 1
        for suffix in ('.prj', '.cpg'):
            shutil.copyfile(source.with_suffix(suffix), target.with_suffix(suffix))
        exported.append({'capa': capa, 'registros': count, 'archivo': str(target)})
    return exported


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reporte', type=Path, default=ROOT / 'salidas/etl/primera-carga.json')
    parser.add_argument('--salida', type=Path, default=ROOT / 'salidas/etl/rechazados_arcmap')
    args = parser.parse_args()
    print(json.dumps(exportar(args.reporte, args.salida), ensure_ascii=False, indent=2))
