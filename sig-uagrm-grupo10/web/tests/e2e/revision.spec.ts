import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos, Elemento } from '../../src/modelo'

const original = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const referencias = JSON.parse(readFileSync(new URL('../fixtures/referencias-dos-sedes.json', import.meta.url), 'utf8')) as { features: Elemento[] }

test('una carrera con GPS y referencia en otra sede conserva ambos y filtra cada botón correctamente', async ({ page }) => {
  const datos = structuredClone(original)
  const entrada = datos.features.find(f => f.properties.capa === 'punto_interes')!
  const unidad = datos.unidades.find(u => u.codigo === 'FH-PSI')!
  const edificio = datos.features.find(f => f.properties.codigo === 'CU-E001')!
  datos.features.push({ ...entrada, properties: { id: 950001, codigo: 'FIXTURE-PSI-CU', capa: 'ambiente', tipo: 'OFICINA', grupo_id: 10, sede_id: entrada.properties.sede_id, unidad_id: unidad.id, edificio_id: edificio.properties.id, verificado_en: '2026-12-03' } })
  const adicional = referencias.features.find(f => f.properties.codigo === 'REF-FH-PSI-CAMPUS')!
  await page.route('**/datos/campus.json', r => r.fulfill({ json: datos }))
  await page.route('**/datos/referencias-modulos.json', r => r.fulfill({ json: { features: [adicional] } }))
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/')
  const filtros = page.getByLabel('Filtrar oficinas en el mapa')
  await filtros.getByLabel('Edificio de las oficinas').selectOption(String(edificio.properties.id))
  await page.getByLabel('Sede universitaria').selectOption('CAMPUS')
  await expect(filtros.getByLabel('Edificio de las oficinas')).toHaveValue('')
  await expect(page.locator('.oficina-carrera')).toHaveCount(1)
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await page.getByLabel('Carrera o director(a)').fill('FH-PSI')
  const tarjeta = page.getByRole('article')
  await expect(tarjeta).toHaveCount(1)
  await expect(tarjeta.getByRole('button', { name: /Ver (en el mapa|ubicación en el mapa)/ })).toHaveCount(2)
  await page.getByLabel('Estado de ubicación').selectOption('cartografica')
  await expect(tarjeta.getByRole('button')).toHaveCount(1)
  await expect(tarjeta.getByRole('button')).toContainText('CAMPUS')
  await page.getByLabel('Estado de ubicación').selectOption('verificada')
  await expect(tarjeta.getByRole('button')).toHaveCount(1)
  await expect(tarjeta.getByRole('button')).toContainText('CU')
  await page.getByLabel('Estado de ubicación').selectOption('')
  await page.getByLabel('Sede', { exact: true }).selectOption('CAMPUS')
  await expect(tarjeta.getByRole('button')).toHaveCount(1)
  await tarjeta.getByRole('button').click()
  const ficha = page.getByLabel('Ficha del lugar')
  await expect(ficha).toContainText('Referencia de la fuente institucional')
  await expect(ficha.getByRole('link', { name: 'Fuente institucional de ubicación' })).toHaveAttribute('href', 'https://www.uagrm.edu.bo/carreras/fh-cps')
  await page.getByRole('button', { name: 'Cerrar ficha' }).click()
  await page.getByLabel('¿Dónde queda…?').fill('FH-PSI')
  const resultado = page.getByRole('button', { name: /FH-PSI · CU \/ CAMPUS/ })
  await resultado.click()
  await expect(ficha.getByRole('button', { name: /Ver oficina en el mapa/ })).toHaveCount(1)
  await expect(ficha.getByRole('button', { name: /Ver ubicación en el mapa/ })).toHaveCount(1)
})

test('la selección múltiple sigue visible al pasar a una sede sin esos edificios', async ({ page }) => {
  await page.goto('/')
  const consulta = page.getByRole('region', { name: 'Consultar información de las capas' })
  await consulta.getByLabel('Capa de resultados').selectOption('ambiente')
  const grupo = consulta.getByRole('group', { name: 'Atributos de los resultados', exact: true })
  await grupo.getByRole('button', { name: 'Añadir condición' }).click()
  await grupo.getByLabel('Campo 1', { exact: true }).selectOption('edificio')
  await grupo.getByLabel('Comparación 1', { exact: true }).selectOption('uno_de')
  const valor = grupo.getByLabel('Valor 1', { exact: true })
  await valor.selectOption(['CU-E001', 'CU-E002'])
  await page.getByLabel('Sede universitaria').selectOption('CAMPUS')
  await expect(valor.locator('option:checked')).toHaveText(['CU-E001 · 0', 'CU-E002 · 0'])
  await expect(consulta.getByRole('status')).toHaveText(/0 de \d+ elementos coinciden/)
  await page.getByLabel('Sede universitaria').selectOption('CU')
  await expect(valor).toHaveValues(['CU-E001', 'CU-E002'])
})
