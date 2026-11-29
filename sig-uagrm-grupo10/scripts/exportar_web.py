"""Genera una copia pública de lectura desde el ETL y SQL, nunca de puntos supuestos."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys

from probar_etl import base_aislada, verificar_originales
from etl.cargar import cargar_plan, plan_completo
from etl.comun import ROOT
from psycopg import sql
from exportar_directorio import exportar as exportar_referencias


def exportar(conn, target, report):
    features = []
    for capa in ('sede', 'edificio', 'area', 'via', 'ambiente', 'punto_interes'):
        table = 'v_' + capa if capa in ('ambiente', 'punto_interes') else capa
        query = sql.SQL("""select jsonb_build_object('type','Feature','geometry',st_asgeojson(t.geom)::jsonb,
          'properties',(to_jsonb(t)-'geom'-'centro'-'geojson') || jsonb_build_object('capa',%s::text))
          from public.{} t where geom is not null order by codigo""").format(sql.Identifier(table))
        features.extend(r[0] for r in conn.execute(query, (capa,)))
        # El cliente usa el mismo cast de geometría que PostgREST ::json.
        assert conn.execute(sql.SQL('select geom::json from public.{} where geom is not null limit 1').format(sql.Identifier(table))).fetchone() is not None or capa == 'ambiente'
    units = [r[0] for r in conn.execute('select to_jsonb(u) from unidad u order by codigo')]
    legend = [r[0] for r in conn.execute('select to_jsonb(l) from v_leyenda l order by capa,orden,tipo')]
    types = []
    for capa, table in (('ambiente', 'tipo_ambiente'), ('punto_interes', 'tipo_punto'), ('area', 'tipo_area'), ('via', 'tipo_via')):
        types.extend({'capa': capa, 'id': row[0], 'codigo': row[1]} for row in conn.execute(sql.SQL('select id,codigo from {}').format(sql.Identifier(table))))
    result = {'meta': {'origen': 'Copia local del ETL validado', 'generado_en': datetime.now(timezone.utc).isoformat(),
                       'totales_etl': report['totales'], 'ambientes_referencia_excluidos': 17,
                       'nota': 'Las oficinas de dirección de carrera todavía no tienen coordenadas levantadas.'},
              'features': features, 'unidades': units, 'leyenda': legend, 'tipos': types}
    target = Path(target).resolve()
    if any(target.is_relative_to(ROOT / folder) for folder in ('docs', 'datos')):
        raise ValueError('Salida protegida')
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':'), default=str), encoding='utf8')
    return {'features': len(features), 'unidades': len(units), 'leyenda': len(legend), 'bytes': target.stat().st_size}


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf8')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--salida', type=Path, default=ROOT / 'web/public/datos/campus.json')
    args = parser.parse_args()
    verificar_originales()
    print('Referencias textuales:', exportar_referencias())
    with base_aislada() as conn:
        report = cargar_plan(conn, plan_completo())
        print(exportar(conn, args.salida, report), flush=True)
    verificar_originales()


if __name__ == '__main__':
    main()
