"""Pruebas de conversiones y escenarios de rechazo; fixtures siempre temporales."""
import json
from pathlib import Path
import tempfile
import unittest
import subprocess
import sys
import os

from shapely.geometry import Point, Polygon, mapping

from etl.comun import booleano, entero, fecha, geometria, lista, escribir_reporte, ROOT
from etl.cargar import cargar_plan


class Conversiones(unittest.TestCase):
    def test_booleanos(self):
        self.assertTrue(booleano('S'))
        self.assertFalse(booleano('N'))
        self.assertIsNone(booleano(''))
        self.assertIsNone(booleano(float('nan')))
        with self.assertRaises(ValueError):
            booleano('SI')

    def test_listas(self):
        self.assertEqual(lista('Atención; Información'), ['Atención', 'Información'])
        self.assertEqual(lista('{"a,b","c\\"d","e\\\\f"}'), ['a,b', 'c"d', 'e\\f'])
        self.assertEqual(lista('{}'), [])
        self.assertEqual(lista('{"NULL"}'), ['NULL'])
        for bad in ('{a,NULL}', '{"a}', '{{a}}'):
            with self.assertRaises(ValueError):
                lista(bad)

    def test_numeros_fechas(self):
        self.assertEqual(entero(2.0), 2)
        self.assertIsNone(fecha(''))
        self.assertEqual(str(fecha('2026-11-27')), '2026-11-27')
        for bad in (2.1, True):
            with self.assertRaises(ValueError):
                entero(bad)

    def test_geometrias(self):
        with self.assertRaises(ValueError):
            geometria(Point(300, 0), 'ambiente')
        with self.assertRaises(ValueError):
            geometria(Point(0, 0, 2), 'ambiente')
        with self.assertRaises(ValueError):
            geometria(Polygon([(0, 0), (1, 1), (0, 1), (1, 0)]), 'edificio')
        self.assertIsInstance(geometria(Polygon([(0, 0), (1, 0), (1, 1), (0, 0)]), 'edificio'), str)

    def test_originales_protegidos(self):
        for folder in ('datos', 'docs'):
            with self.assertRaises(ValueError):
                escribir_reporte(ROOT / folder / 'no-escribir.json', {})

    def test_cli_bloquea_ejemplos(self):
        result = subprocess.run([sys.executable, str(ROOT / 'etl/cargar.py'), '--capa', 'ambiente', '--archivo',
                                 str(ROOT / 'etl/ejemplos/ambiente_prueba.geojson')], capture_output=True, text=True)
        self.assertEqual(result.returncode, 2)
        self.assertIn('--permitir-pruebas --simular', result.stderr)


def integracion(conn):
    checks = 0
    def verify(condition, message):
        nonlocal checks
        assert condition, message
        checks += 1

    with tempfile.TemporaryDirectory(prefix='sig-etl-') as folder:
        folder = Path(folder)
        # Un punto obtenido del polígono real sirve solo de fixture sintético, nunca como oficina.
        lon, lat, building, sede = conn.execute('''select st_x(st_pointonsurface(e.geom)),st_y(st_pointonsurface(e.geom)),e.codigo,s.codigo
            from edificio e join sede s on s.id=e.sede_id where s.codigo='CU' order by e.codigo limit 1''').fetchone()
        path = folder / 'ambiente_sintetico.geojson'
        def feature(code, **extra):
            props = {'CODIGO': code, 'NOMBRE': 'PRUEBA SINTÉTICA, NO ES OFICINA', 'TIPO': 'OFICINA',
                     'EDIFICIO': building, 'SEDE': sede, 'PRUEBA': True, **extra}
            return {'type': 'Feature', 'geometry': mapping(Point(lon, lat)), 'properties': props}
        def write(features):
            path.write_text(json.dumps({'type': 'FeatureCollection', 'features': features}), encoding='utf8')
        with conn.transaction(force_rollback=True):
            write([feature('PRUEBA-01'), feature('PRUEBA-02'), feature('PRUEBA-03')])
            report = cargar_plan(conn, [('ambiente', path, 10)])
            verify(report['totales']['insertados'] == 3, 'Tres puntos de prueba no cargaron')
            report = cargar_plan(conn, [('ambiente', path, 10)])
            verify(report['totales']['sin_cambios'] == 3, 'Puntos no idempotentes')
            write([feature('PRUEBA-01', NOMBRE='Etiqueta de prueba actualizada')])
            report = cargar_plan(conn, [('ambiente', path, 10)])
            verify(report['totales']['actualizados'] == 1, 'Upsert no actualiza')
            write([feature('PRUEBA-DUP'), feature('PRUEBA-DUP'), feature('PRUEBA-FK', EDIFICIO='NO-EXISTE')])
            report = cargar_plan(conn, [('ambiente', path, 10)])
            verify(report['totales']['rechazados'] == 3, 'Duplicados/FK desconocida aceptados')
            far = feature('PRUEBA-FUERA')
            far['geometry'] = mapping(Point(0, 0))
            write([feature('PRUEBA-VALIDO'), far])
            report = cargar_plan(conn, [('ambiente', path, 10)])
            verify(report['totales']['insertados'] == 1 and report['totales']['rechazados'] == 1, 'Aislamiento de fallo espacial')
            write([feature('PRUEBA-ROLLBACK')])
            cargar_plan(conn, [('ambiente', path, 10)], simular=True)
            verify(conn.execute("select count(*) from ambiente where codigo='PRUEBA-ROLLBACK'").fetchone()[0] == 0, 'Simulación no revierte')
            # Proyección conocida a UTM: el lector debe transformarla a 4326, no reasignar CRS.
            import geopandas as gpd
            projected = folder / 'proyectado.gpkg'
            frame = gpd.GeoDataFrame([{'CODIGO': 'PRUEBA-UTM', 'NOMBRE': 'PRUEBA', 'TIPO': 'OFICINA', 'EDIFICIO': building}], geometry=[Point(lon, lat)], crs=4326)
            frame.to_crs(32720).to_file(projected, engine='pyogrio')
            report = cargar_plan(conn, [('ambiente', projected, 10)])
            verify(report['totales']['insertados'] == 1, 'Transformación CRS falló')
            verify(any('CRS convertido' in str(w) for w in report['archivos'][0]['advertencias']), 'CRS sin advertencia')
            write([feature('PRUEBA-RANGO', PISO=999999), feature('PRUEBA-NOMBRE', NOMBRE=None)])
            report = cargar_plan(conn, [('ambiente', path, 10)])
            verify(report['totales']['rechazados'] == 2, 'Rango/nombre no rechazados por fila')
            points_path = folder / 'puntos.geojson'
            points_path.write_text(json.dumps({'type': 'FeatureCollection', 'features': [
                feature('PRUEBA-BOOL', TIPO='ENTRADA', ACCESIBLE='SI'),
                feature('PRUEBA-NULO', TIPO='ENTRADA', ACCESIBLE=None)]}), encoding='utf8')
            report = cargar_plan(conn, [('punto_interes', points_path, 10)])
            verify(report['totales']['insertados'] == 1 and report['totales']['rechazados'] == 1, 'Booleano inválido no aislado')
            verify(conn.execute("select accesible from punto_interes where codigo='PRUEBA-NULO'").fetchone()[0] is None, 'Desconocido convertido en booleano')
        verify(conn.execute('select count(*) from ambiente').fetchone()[0] == 0, 'Fixtures persistieron')
        try:
            cargar_plan(conn, [('ambiente', ROOT / 'datos/shapefiles_base_osm/ambiente_referencia.shp', 10)])
        except ValueError:
            verify(True, 'Referencia bloqueada')
        else:
            verify(False, 'Referencia aceptada')
        write([feature('PRUEBA-FATAL')])
        try:
            cargar_plan(conn, [('ambiente', path, 10), ('ambiente', folder / 'no-existe.shp', 10)])
        except Exception:
            pass
        else:
            verify(False, 'Archivo ausente no produjo error fatal')
        verify(conn.execute("select count(*) from ambiente where codigo='PRUEBA-FATAL'").fetchone()[0] == 0, 'Error fatal no revirtió el plan')
        cli = subprocess.run([sys.executable, str(ROOT / 'etl/cargar.py'), '--capa', 'ambiente', '--archivo',
                              str(ROOT / 'etl/ejemplos/ambiente_prueba.geojson'), '--permitir-pruebas', '--simular',
                              '--reporte', str(folder / 'simulacion-cli.json')], capture_output=True, text=True,
                             env={**os.environ, 'DATABASE_URL': conn.info.dsn, 'PYTHONIOENCODING': 'utf-8'})
        verify(cli.returncode == 0, 'CLI simulación falló: ' + cli.stderr)
        verify(json.loads((folder / 'simulacion-cli.json').read_text(encoding='utf8'))['totales']['insertados'] == 3, 'CLI no procesó los 3 ejemplos')
        verify(conn.execute('select count(*) from ambiente').fetchone()[0] == 0, 'CLI dejó ejemplos en la base')
    return checks


if __name__ == '__main__':
    unittest.main()
