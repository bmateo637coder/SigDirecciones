import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Datos, Elemento } from '../src/modelo'
import type { PendienteCampo } from '../src/colaCampo'
import { prepararOficina } from '../src/ubicacion'

const mock = vi.hoisted(() => ({ from: vi.fn() }))
vi.mock('../src/datos', () => ({ clienteEditor: () => mock, cargarDatos: vi.fn() }))
const raw = JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const entrada = raw.features.find(f => f.properties.capa === 'punto_interes')!
if (entrada.geometry.type !== 'Point') throw new Error('Falta geometría de fixture')
const [lon, lat] = entrada.geometry.coordinates
const p: PendienteCampo = { id: 'uuid-local', proyecto: 'fixture', usuario: 'cuenta', creado: '2026-11-30T12:00:00Z', estado: 'pendiente', detalle: '', original: null, verificadoEn: '2026-11-30',
  form: { unidadId: raw.unidades.find(u => u.codigo === 'FICCT-SIS')!.id, sedeId: Number(entrada.properties.sede_id), edificioId: null, codigo: 'FICCT-SIS-DIR-ABC123', nombre: 'Oficina aislada', latitud: String(lat), longitud: String(lon), piso: '', referencia: 'captura', telefono: '', horario: '', verificada: true } }
const valores = { ...prepararOficina(raw, p.form), verificado_en: p.verificadoEn }
const original: Elemento = { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: { ...valores, capa: 'ambiente', id: 999999, actualizado_en: '2026-11-30T12:00:00Z' } }
const conOficina = (oficina: Elemento): Datos => ({ ...raw, features: [...raw.features, oficina] })

beforeEach(() => { mock.from.mockReset() })
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
describe('envío seguro de capturas de campo', () => {
  it('mantiene el código idempotente y la fecha de verificación de la captura al insertar', async () => {
    const single = vi.fn(async () => ({ data: { id: 999999 }, error: null })), select = vi.fn(() => ({ single })), insert = vi.fn(() => ({ select }))
    mock.from.mockReturnValue({ insert })
    await (await import('../src/colaCampo')).enviarPendiente(p, raw)
    expect(insert).toHaveBeenCalledWith(valores)
  })
  it('reconoce un POST aplicado cuya respuesta se perdió y no duplica la oficina', async () => {
    await (await import('../src/colaCampo')).enviarPendiente(p, conOficina(original))
    expect(mock.from).not.toHaveBeenCalled()
  })
  it('un código existente con otros datos no se considera confirmación propia', async () => {
    const distinta = { ...original, properties: { ...original.properties, nombre: 'Nombre del compañero' } }
    await expect((await import('../src/colaCampo')).enviarPendiente(p, conOficina(distinta))).rejects.toThrow('código ya existe')
    expect(mock.from).not.toHaveBeenCalled()
  })
  it('no sobrescribe una oficina modificada por otra persona durante el trabajo offline', async () => {
    const otra = { ...original, properties: { ...original.properties, nombre: 'Modificada', actualizado_en: '2026-12-01T10:00:00Z' } }
    await expect((await import('../src/colaCampo')).enviarPendiente({ ...p, original, form: { ...p.form, referencia: 'Mi cambio' } }, conOficina(otra))).rejects.toThrow('Otra persona')
    expect(mock.from).not.toHaveBeenCalled()
  })
  it('un PATCH ya confirmado se reconoce aunque su timestamp haya cambiado', async () => {
    const actual = { ...original, properties: { ...original.properties, actualizado_en: '2026-12-01T10:00:00Z' } }
    await (await import('../src/colaCampo')).enviarPendiente({ ...p, original }, conOficina(actual))
    expect(mock.from).not.toHaveBeenCalled()
  })
  it('vuelve a validar el límite de la sede antes de enviar', async () => {
    await expect((await import('../src/colaCampo')).enviarPendiente({ ...p, form: { ...p.form, latitud: '0', longitud: '0' } }, raw)).rejects.toThrow('dentro del límite')
    expect(mock.from).not.toHaveBeenCalled()
  })
  it('la actualización conserva las condiciones de grupo y versión; cero filas es conflicto', async () => {
    const select = vi.fn(async () => ({ data: [], error: null }))
    const builder = { eq: vi.fn(), select }; builder.eq.mockReturnValue(builder)
    mock.from.mockReturnValue({ update: vi.fn(() => builder) })
    await expect((await import('../src/colaCampo')).enviarPendiente({ ...p, original, form: { ...p.form, referencia: 'Cambio local' } }, conOficina(original))).rejects.toThrow('cambió durante el envío')
    expect(builder.eq.mock.calls).toEqual([['id', 999999], ['grupo_id', 10], ['actualizado_en', original.properties.actualizado_en]])
  })
})

describe('acceso de campo del dispositivo', () => {
  it('sin consentimiento guarda la sesión solo en memoria; olvidar elimina el acceso local', async () => {
    const almacen = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => almacen.get(k) ?? null, setItem: (k: string, v: string) => almacen.set(k, v), removeItem: (k: string) => almacen.delete(k) })
    vi.stubGlobal('window', { dispatchEvent: vi.fn() })
    vi.stubGlobal('navigator', { storage: {} })
    const campo = await import('../src/sesionCampo')
    campo.almacenamientoSesion.setItem('sesion', 'tokens_fixture')
    expect(almacen.size).toBe(0)
    expect(campo.almacenamientoSesion.getItem('sesion')).toBe('tokens_fixture')
    campo.recordarEquipo(false)
    expect(campo.almacenamientoSesion.getItem('sesion')).toBe('tokens_fixture')
    campo.recordarEquipo(true)
    campo.almacenamientoSesion.setItem('sesion', 'tokens_fixture')
    expect([...almacen.values()]).toContain('tokens_fixture')
    // Una sesión quitada desde otra pestaña no revive desde una copia en memoria.
    const claveSesion = [...almacen.keys()].find(k => k.endsWith(':sesion'))!
    almacen.delete(claveSesion)
    expect(campo.almacenamientoSesion.getItem('sesion')).toBeNull()
    campo.almacenamientoSesion.setItem('sesion', 'nueva_sesion_fixture')
    campo.recordarEquipo(false)
    expect(campo.almacenamientoSesion.getItem('sesion')).toBe('nueva_sesion_fixture')
    campo.olvidarEquipo()
    expect(campo.equipoHabilitado()).toBe(false)
    expect(campo.almacenamientoSesion.getItem('sesion')).toBeNull()
    expect(campo.leerAcceso()).toBeNull()
  })
})
