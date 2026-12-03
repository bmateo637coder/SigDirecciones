import { test, expect, type Page } from '@playwright/test'
async function abrirOpciones(page: Page) {
  await page.getByLabel('Estado de la aplicación').locator('summary').first().click()
}

async function ofrecer(page: Page, resultado: 'accepted' | 'dismissed' | 'error') {
  await page.evaluate(resultado => {
    const control = window as Window & { llamadasInstalacion?: number }
    const evento = new Event('beforeinstallprompt', { cancelable: true })
    Object.assign(evento, {
      prompt: async () => {
        control.llamadasInstalacion = (control.llamadasInstalacion || 0) + 1
        if (resultado === 'error') throw new Error('Solicitud no disponible')
      },
      userChoice: Promise.resolve({ outcome: resultado }),
    })
    window.dispatchEvent(evento)
  }, resultado)
}

test('instalación disponible en Opciones, sin ocupar el mapa; diálogo accesible', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile Safari/537.36' }))
  await page.goto('/')
  const instalar = page.getByRole('button', { name: 'Instalar Mapa UAGRM', exact: true })
  await expect(instalar).not.toBeVisible()
  await abrirOpciones(page)
  await expect(instalar).toBeInViewport()
  await instalar.click()
  const dialogo = page.getByRole('dialog', { name: 'Instalar Mapa UAGRM' })
  await expect(dialogo).toBeVisible()
  await expect(dialogo.locator('details').first()).toHaveAttribute('open', '')
  await expect(dialogo.getByText('Abre este enlace en Chrome.', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: '../salidas/web/instalar-app-celular.png', fullPage: true })
  await page.keyboard.press('Escape')
  await expect(dialogo).not.toBeVisible()
  await expect(instalar).toBeFocused()
  await instalar.click()
  await dialogo.getByRole('button', { name: 'Entendido', exact: true }).click()
  await expect(dialogo).not.toBeVisible()
})

test('iPhone muestra los pasos de Compartir y Añadir a pantalla de inicio', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' })
  const page = await context.newPage()
  await page.goto('http://127.0.0.1:5173/')
  await abrirOpciones(page)
  await page.getByRole('button', { name: 'Instalar Mapa UAGRM', exact: true }).click()
  const pasos = page.getByRole('dialog').locator('details', { has: page.locator('summary', { hasText: 'iPhone o iPad' }) })
  await expect(pasos).toHaveAttribute('open', '')
  await expect(pasos.getByText('Compartir', { exact: true })).toBeVisible()
  await expect(pasos.getByText('Añadir a pantalla de inicio', { exact: true })).toBeVisible()
  await context.close()
})

test('conserva la oferta recibida durante la carga y la usa una sola vez', async ({ page }) => {
  let liberar!: () => void
  const espera = new Promise<void>(resolver => { liberar = resolver })
  await page.route('**/datos/campus.json', async ruta => { await espera; await ruta.continue() })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Cargando el mapa de la UAGRM' })).toBeVisible()
  await ofrecer(page, 'accepted')
  liberar()
  await abrirOpciones(page)
  const instalar = page.getByRole('button', { name: 'Instalar Mapa UAGRM', exact: true })
  await instalar.click()
  await expect(page.locator('.aviso-instalacion')).toContainText('Solicitud aceptada.')
  expect(await page.evaluate(() => (window as Window & { llamadasInstalacion?: number }).llamadasInstalacion)).toBe(1)
  await instalar.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.evaluate(() => (window as Window & { llamadasInstalacion?: number }).llamadasInstalacion)).toBe(1)
})

test('cancelar o fallar no oculta el acceso; una oferta nueva permite instalar', async ({ page }) => {
  const errores: string[] = []
  page.on('pageerror', error => errores.push(error.message))
  await page.goto('/')
  await abrirOpciones(page)
  const instalar = page.getByRole('button', { name: 'Instalar Mapa UAGRM', exact: true })
  await expect(instalar).toBeVisible()
  for (const resultado of ['dismissed', 'error'] as const) {
    await ofrecer(page, resultado)
    await instalar.click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo).toBeVisible()
    await expect(dialogo.getByRole('status')).toContainText(resultado === 'error' ? 'No se pudo abrir' : 'Cancelaste')
    await dialogo.getByRole('button', { name: 'Cerrar instrucciones de instalación' }).click()
    await expect(instalar).toBeEnabled()
  }
  await instalar.click()
  await ofrecer(page, 'accepted')
  await page.getByRole('button', { name: 'Instalar ahora', exact: true }).click()
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await expect(page.getByRole('dialog')).not.toBeVisible()
  await expect(page.getByText('App instalada', { exact: true })).toBeVisible()
  await expect(instalar).toHaveCount(0)
  expect(errores).toEqual([])
})

test('una app abierta desde el inicio como instalada no ofrece reinstalar', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
  await page.goto('/')
  await expect(page.getByText('App instalada', { exact: true })).not.toBeVisible()
  await abrirOpciones(page)
  await expect(page.getByText('App instalada', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Instalar Mapa UAGRM', exact: true })).toHaveCount(0)
})
