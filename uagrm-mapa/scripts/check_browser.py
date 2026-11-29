"""Prueba de integración local; no guarda puntos de prueba en el sitio publicado."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
import http.server,threading,functools
class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',8091),functools.partial(QuietHandler,directory=str(Path(__file__).resolve().parents[1]/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r'C:/Program Files/Google/Chrome/Application/chrome.exe', headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('pageerror',lambda error: print('JS ERROR:',error))
    page.goto('http://127.0.0.1:8091', wait_until='domcontentloaded')
    page.wait_for_function("document.querySelectorAll('.card').length === 43")
    page.wait_for_function("window.arcgisView && window.arcgisView.ready && document.querySelector('#mapped').textContent.startsWith('43 ')", timeout=90000)
    assert page.evaluate("window.arcgisView.declaredClass") == 'esri.views.MapView'
    assert page.evaluate("window.arcgisView.constraints.minZoom") == 15
    assert page.evaluate("window.arcgisView.constraints.geometry !== null")
    assert page.locator('#faculty option[value="FAICHI"]').count() == 0
    assert page.locator('#count').inner_text() == '43 de 43 carreras'
    page.locator('#search').fill('contaduria')
    assert page.locator('.card').count() > 0
    page.locator('#search').fill('')
    page.locator('#faculty').select_option('FP')
    assert page.locator('.card').count() == 8
    page.locator('.card').first.click()
    assert page.locator('#detail').is_visible()
    page.get_by_role('button', name='Marcar oficina en el mapa').click()
    page.locator('#map').click(position={"x": 200, "y": 200})
    page.locator('#capture').wait_for(state='visible',timeout=15000)
    page.locator('#longitude').fill('-63.196')
    page.locator('#latitude').fill('-17.776')
    page.locator('#captureNote').fill('Punto sintético de prueba, no es una oficina real')
    page.get_by_role('button', name='Guardar ubicación').click()
    assert page.locator('#mapped').inner_text() == '43 carreras con referencia en el mapa'
    page.reload(wait_until='domcontentloaded')
    page.wait_for_function("window.arcgisView && window.arcgisView.ready && document.querySelector('#mapped').textContent.startsWith('43 ')", timeout=90000)
    page.locator('#status').select_option('survey')
    assert page.locator('.card').count() == 1
    # Invalid projected coordinates must not overwrite saved data.
    invalid = {"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[480000,8030000]}}]}
    page.locator('#file').set_input_files({"name":"invalid.geojson","mimeType":"application/json","buffer":json.dumps(invalid).encode()})
    page.wait_for_function("document.querySelector('#message').textContent.includes('WGS84')")
    assert page.locator('#mapped').inner_text().startswith('43 ')
    outside = {"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[-63.879,-17.397]}}]}
    page.locator('#file').set_input_files({"name":"provincia.geojson","mimeType":"application/json","buffer":json.dumps(outside).encode()})
    page.wait_for_function("document.querySelector('#message').textContent.includes('fuera de la Ciudad Universitaria')")
    assert page.locator('#mapped').inner_text().startswith('43 ')
    page.locator('#help').click()
    with page.expect_download() as info:
        page.locator('#exportPoints').click()
    assert info.value.suggested_filename == 'oficinas-arcmap.csv'
    page.locator('#clear').click()
    assert page.locator('#mapped').inner_text().startswith('43 ')
    assert page.locator('.card').count() == 0
    page.locator('#closeGuide').click()
    page.locator('#status').select_option('')
    page.locator('#basemap').click()
    assert page.locator('#basemap').inner_text() == 'Mapa de calles'
    page.locator('#basemap').click()
    page.locator('.card').first.click()
    assert page.locator('.locationEvidence').is_visible()
    assert 'uagrm.edu.bo' in page.locator('.locationEvidence a').first.get_attribute('href')
    page.locator('#closeDetail').click()
    Path('outputs').mkdir(exist_ok=True)
    page.screenshot(path='outputs/desktop.png')
    page.set_viewport_size({"width":390,"height":844})
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Desbordamiento horizontal en móvil'
    Path('outputs').mkdir(exist_ok=True)
    page.screenshot(path='outputs/mobile.png')
    assert not errors, errors
    print('OK: directorio, búsqueda sin tildes, filtros, ficha, registro, persistencia, rechazo de coordenadas proyectadas, exportación y pantalla móvil.')
    browser.close()
