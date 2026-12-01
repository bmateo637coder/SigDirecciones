import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Datos } from '../../src/modelo'

test('búsqueda con teclado: flechas, Escape sin reabrir y Enter para abrir la ficha', async ({ page }) => {
  await page.goto('/')
  const input = page.getByLabel('¿Dónde queda…?')
  await input.fill('CU-E001')
  const resultado = page.getByRole('button', { name: /CU-E001 · CU/ })
  await expect(resultado).toBeVisible()
  await input.press('ArrowDown')
  await expect(resultado).toBeFocused()
  await resultado.press('Escape')
  await expect(input).toBeFocused()
  await expect(resultado).toHaveCount(0)
  await expect(input).toHaveValue('CU-E001')
  await input.press('Tab'); await input.focus()
  await expect(resultado).toBeVisible()
  await input.press('Enter')
  await expect(page.getByRole('complementary', { name: 'Ficha del lugar' })).toContainText('CU-E001')
})

test('las fichas permiten comprobar material, acceso, techo y datos desconocidos', async ({ page }) => {
  const raw = JSON.parse(readFileSync(new URL('../../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
  const area = raw.features.find(f => f.properties.capa === 'area' && f.properties.sede_id === raw.features.find(f => f.properties.codigo === 'CU')!.properties.id)!
  area.properties.material = 'cesped_natural'; area.properties.acceso = 'publico'; area.properties.capacidad = 0
  const via = raw.features.find(f => f.properties.capa === 'via' && f.properties.sede_id === area.properties.sede_id)!
  via.properties.techado = true; via.properties.accesible = null
  await page.route('**/datos/campus.json', route => route.fulfill({ json: raw }))
  await page.goto('/')
  await page.getByRole('button', { name: new RegExp(`Ver ficha de .*${area.properties.codigo}$`) }).focus()
  await page.keyboard.press('Enter')
  const ficha = page.getByRole('complementary', { name: 'Ficha del lugar' })
  await expect(ficha.locator('.dato').filter({ has: page.getByText('Material', { exact: true }) })).toHaveText('MaterialCésped natural')
  await expect(ficha.locator('.dato').filter({ has: page.getByText('Acceso', { exact: true }) })).toHaveText('AccesoPúblico')
  await expect(ficha.locator('.dato').filter({ has: page.getByText('Capacidad', { exact: true }) })).toHaveText('Capacidad0')
  await page.getByRole('button', { name: 'Cerrar ficha' }).click()
  await page.getByRole('button', { name: new RegExp(`Ver ficha de .*${via.properties.codigo}$`) }).focus()
  await page.keyboard.press('Enter')
  await expect(ficha.locator('.dato').filter({ has: page.getByText('Techado', { exact: true }) })).toHaveText('TechadoSí')
  await expect(ficha.locator('.dato').filter({ has: page.getByText('Accesibilidad', { exact: true }) })).toHaveText('AccesibilidadSin datos')
})
