import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos, Elemento } from '../../src/modelo'

const original = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos

test('mapa final: contador, filtros de oficinas y referencias diferenciadas, sin avisos permanentes', async ({ page }) => {
  const datos = structuredClone(original)
  const entrada = datos.features.find(f => f.properties.capa === 'punto_interes' && f.geometry.type === 'Point')!
  if (entrada.geometry.type !== 'Point') throw new Error('Falta entrada para fixture')
  const [x, y] = entrada.geometry.coordinates
  const edificio = datos.features.find(f => f.properties.capa === 'edificio' && f.properties.sede_id === entrada.properties.sede_id)!
  edificio.geometry = { type: 'Polygon', coordinates: [[[x - .0001, y - .0001], [x + .0001, y - .0001], [x + .0001, y + .0001], [x - .0001, y + .0001], [x - .0001, y - .0001]]] }
  const carrera = datos.unidades.find(u => u.codigo === 'FICCT-SIS')!
  const otra = datos.unidades.find(u => u.codigo === 'FCET-QUI')!
  for (const [id, verificado_en, piso] of [[910001, '2026-12-03', 0], [910002, null, 2]] as const) datos.features.push({ ...entrada, properties: { id, codigo: `FIXTURE-${id}`, capa: 'ambiente', nombre: 'Oficina fixture', unidad_id: carrera.id, grupo_id: 10, sede_id: entrada.properties.sede_id, tipo: 'OFICINA', edificio_id: edificio.properties.id, piso, telefono: '123', verificado_en } })
  const aproximada: Elemento = { ...entrada, properties: { id: -otra.id, capa: 'ambiente', codigo: 'REF-FIXTURE', nombre: 'Referencia de módulo', unidad_id: otra.id, unidad_codigo: otra.codigo, grupo_id: 10, edificio_id: edificio.properties.id, referencia_aproximada: true, tipo: 'OFICINA', referencia: 'Módulo documental, no oficina exacta' } }
  await page.route('**/datos/campus.json', r => r.fulfill({ json: datos }))
  await page.route('**/datos/referencias-modulos.json', r => r.fulfill({ json: { features: [aproximada] } }))
  const errores: string[] = []
  page.on('pageerror', e => errores.push(e.message))
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Buscar actualización', exact: true })).not.toBeVisible()
  const contador = page.getByLabel('Puntos en el mapa')
  await expect(contador).toContainText('4 puntos en las capas activas')
  await expect(page.locator('.referencia-aproximada')).toHaveCount(1)
  await page.getByRole('button', { name: /Ver ficha de Referencia aproximada/ }).click()
  await expect(page.getByLabel('Ficha del lugar')).toContainText('oficina exacta pendiente')
  await expect(page.getByRole('button', { name: 'Cómo llegar', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Cerrar ficha', exact: true }).click()
  const filtros = page.getByLabel('Filtrar oficinas en el mapa')
  await filtros.getByLabel('Verificación de las oficinas').selectOption('verificada')
  await expect(contador).toContainText('2 puntos en las capas activas')
  await expect(page.locator('.referencia-aproximada')).toHaveCount(0)
  await filtros.getByLabel('Edificio de las oficinas').selectOption(String(edificio.properties.id))
  await filtros.getByText('Más condiciones de oficina', { exact: true }).click()
  await filtros.getByLabel('Piso desde', { exact: true }).fill('1')
  await expect(contador).toContainText('1 punto en las capas activas')
  await filtros.getByRole('button', { name: 'Limpiar filtros de oficinas' }).click()
  await expect(contador).toContainText('4 puntos en las capas activas')
  await filtros.getByLabel('Verificación de las oficinas').selectOption('verificada')
  await page.getByRole('button', { name: 'Directorio', exact: true }).click()
  await page.getByLabel('Carrera o director(a)').fill('FCET-QUI')
  await page.getByRole('button', { name: /Ver módulo aproximado/ }).click()
  await expect(page.locator('.referencia-aproximada')).toHaveCount(1)
  await expect(filtros.getByLabel('Verificación de las oficinas')).toHaveValue('')
  await page.getByRole('button', { name: 'Cerrar ficha', exact: true }).click()
  await page.getByRole('button', { name: 'Ocultar todas', exact: true }).click()
  await expect(contador).toContainText('0 puntos en las capas activas')
  await page.getByRole('button', { name: 'Mostrar todas', exact: true }).click()
  await page.screenshot({ path: '../salidas/web/version-final.png', fullPage: true })
  expect(errores).toEqual([])
})

test('consulta avanzada: rango, selección múltiple y cruce por ausencia con referencias dibujadas', async ({ page }) => {
  await page.goto('/')
  const consulta = page.getByLabel('Consultar información de las capas')
  await consulta.getByLabel('Capa de resultados').selectOption('edificio')
  const grupo = consulta.getByRole('group', { name: 'Atributos de los resultados', exact: true })
  await grupo.getByRole('button', { name: 'Añadir condición' }).click()
  await grupo.getByLabel('Campo 1', { exact: true }).selectOption('pisos')
  await grupo.getByLabel('Comparación 1', { exact: true }).selectOption('entre')
  await grupo.getByLabel('Desde 1', { exact: true }).fill('1')
  await grupo.getByLabel('Hasta 1', { exact: true }).fill('4')
  await expect(consulta.getByRole('alert')).toHaveCount(0)
  await grupo.getByLabel('Hasta 1', { exact: true }).fill('0')
  await expect(consulta.getByRole('alert')).toContainText('rango válido')
  await grupo.getByLabel('Hasta 1', { exact: true }).fill('4')
  await grupo.getByRole('button', { name: 'Añadir condición' }).click()
  await grupo.getByLabel('Campo 2', { exact: true }).selectOption('uso')
  await grupo.getByLabel('Comparación 2', { exact: true }).selectOption('uno_de')
  await grupo.getByLabel('Valor 2', { exact: true }).selectOption(['academico', 'administrativo'])
  await expect(consulta.getByRole('alert')).toHaveCount(0)
  await consulta.getByLabel('Cruzar con otra capa').check()
  await consulta.getByLabel('Coincidencia entre capas').selectOption('ninguna')
  await consulta.getByLabel('Dibujar referencias del cruce en el mapa').check()
  await expect(page.locator('.referencia-cruce')).toHaveCount(1)
  await expect(consulta).toContainText('Se muestran elementos sin esa relación')
})
