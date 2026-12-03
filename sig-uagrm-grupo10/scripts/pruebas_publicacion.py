"""Pruebas del límite de publicación; no usan el build ni datos reales."""
import base64
import contextlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import zipfile

import preparar_publicacion as publicacion


class Publicacion(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.dist = self.root / 'dist'
        self.dist.mkdir()
        for archivo in ['index.html', 'manifest.webmanifest', 'sw.js', '_headers', 'icon-192.png', 'icon-512.png', 'datos/ubicaciones.json']:
            path = self.dist / archivo
            path.parent.mkdir(exist_ok=True)
            path.write_text('{}', encoding='utf8')
        (self.dist / 'datos/campus.json').write_text(json.dumps({'features': [], 'unidades': [{'tipo': 'carrera'}] * 98}), encoding='utf8')
        (self.dist / 'datos/referencias-modulos.json').write_text(json.dumps({'type': 'FeatureCollection', 'features': []}), encoding='utf8')
        self.addCleanup(patch.stopall)
        patch.object(publicacion, 'DIST', self.dist).start()
        patch.object(publicacion, 'SALIDA', self.root / 'salida').start()

    def preparar(self):
        with contextlib.redirect_stdout(io.StringIO()):
            return publicacion.preparar()

    def test_zip_contiene_solo_raiz_compilada_y_huellas(self):
        evidencia = self.preparar()
        with zipfile.ZipFile(self.root / 'salida/sig-uagrm-grupo10.zip') as zip_file:
            self.assertIn('index.html', zip_file.namelist())
            self.assertNotIn('dist/index.html', zip_file.namelist())
            self.assertEqual(len(zip_file.namelist()), len(evidencia['archivos']))

    def test_rechaza_archivo_inesperado_y_env(self):
        for nombre in ['.env', 'credenciales.txt', 'datos/datos_privados.json']:
            with self.subTest(nombre=nombre):
                path = self.dist / nombre
                path.write_text('no publicar', encoding='utf8')
                with self.assertRaisesRegex(RuntimeError, 'no previsto'):
                    self.preparar()
                path.unlink()

    def test_rechaza_secret_y_service_role_sin_revelar_su_valor(self):
        payload = base64.urlsafe_b64encode(json.dumps({'role': 'service_role'}).encode()).decode().rstrip('=')
        for valor in ['sb_secret_' + 'x' * 24, f'eyJhbGciOiJIUzI1NiJ9.{payload}.firma_sintetica']:
            with self.subTest(tipo=valor[:8]):
                (self.dist / 'sw.js').write_text(valor, encoding='utf8')
                with self.assertRaises(RuntimeError) as error:
                    self.preparar()
                self.assertNotIn(valor, str(error.exception))
                self.assertFalse((self.root / 'salida/sig-uagrm-grupo10.zip').exists())

    def test_rechaza_geometrias_sinteticas_en_copia_publica(self):
        (self.dist / 'datos/campus.json').write_text(json.dumps({'features': [{'properties': {'codigo': 'PRUEBA-OFICINA'}}], 'unidades': [{'tipo': 'carrera'}] * 98}), encoding='utf8')
        with self.assertRaisesRegex(RuntimeError, 'puntos de prueba'):
            self.preparar()

    def test_rechaza_build_del_fixture_de_campo(self):
        (self.dist / 'sw.js').write_text('https://fase5.supabase.test', encoding='utf8')
        with self.assertRaisesRegex(RuntimeError, 'configuración de pruebas'):
            self.preparar()
        self.assertFalse((self.root / 'salida/sig-uagrm-grupo10.zip').exists())

    def test_referencias_no_se_publican_como_gps_verificado(self):
        f = {'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [-63, -17]}, 'properties': {'codigo': 'REF-CARRERA', 'referencia_aproximada': True, 'verificado_en': None}}
        archivo = self.dist / 'datos/referencias-modulos.json'
        archivo.write_text(json.dumps({'type': 'FeatureCollection', 'features': [f]}), encoding='utf8')
        self.preparar()
        for cambios in [{'verificado_en': '2026-12-03'}, {'referencia_aproximada': False}, {'codigo': 'OFICINA-FICTICIA'}]:
            with self.subTest(cambios=cambios):
                copia = {**f, 'properties': {**f['properties'], **cambios}}
                archivo.write_text(json.dumps({'type': 'FeatureCollection', 'features': [copia]}), encoding='utf8')
                with self.assertRaisesRegex(RuntimeError, 'GPS verificado'):
                    self.preparar()

    def test_cartografia_complementaria_rechaza_edificios_sin_sede(self):
        f = {'type': 'Feature', 'geometry': {'type': 'Polygon', 'coordinates': [[[-63, -17], [-63.001, -17], [-63.001, -17.001], [-63, -17]]]},
             'properties': {'id': -20001, 'codigo': 'SEDE-E001', 'capa': 'edificio', 'sede_id': -10001, 'capa_complementaria': True}}
        archivo = self.dist / 'datos/referencias-modulos.json'
        archivo.write_text(json.dumps({'type': 'FeatureCollection', 'features': [], 'capas_complementarias': [f]}), encoding='utf8')
        with self.assertRaisesRegex(RuntimeError, 'vínculos incorrectos'):
            self.preparar()


if __name__ == '__main__':
    unittest.main(verbosity=2)
