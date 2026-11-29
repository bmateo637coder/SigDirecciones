import { afterEach, describe, expect, it, vi } from 'vitest'
import { atributosPermitidos, hoyLocal, puntoEWKT, validarFoto } from '../src/administracion'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
describe('administración', () => {
  it('no permite añadir coordenadas ni verificación a una unidad, ni cambiar autoría', () => {
    expect(atributosPermitidos('unidad', { nombre: 'Sistemas', geom: 'falso', verificado_en: '2026-11-27', grupo_id: 9, id: 3 })).toEqual({ nombre: 'Sistemas' })
    expect(atributosPermitidos('ambiente', { nombre: 'Dirección', geom: 'SRID=4326;POINT(0 0)', grupo_id: 9, actualizado_en: 'otra' })).toEqual({ nombre: 'Dirección', geom: 'SRID=4326;POINT(0 0)' })
  })
  it('construye geometrías solo a partir de números válidos y fecha del día local', () => {
    expect(puntoEWKT(-63.2, -17.7)).toBe('SRID=4326;POINT(-63.2 -17.7)')
    expect(() => puntoEWKT(NaN, 0)).toThrow('inválidas')
    expect(() => puntoEWKT(181, 0)).toThrow('inválidas')
    expect(hoyLocal(new Date(2026, 10, 27, 23, 59))).toBe('2026-11-27')
  })
  it('limita formato y peso como Storage, sin SVG ejecutable ni archivos vacíos', () => {
    expect(validarFoto({ type: 'image/jpeg', size: 1024 })).toBe('jpg')
    expect(() => validarFoto({ type: 'image/svg+xml', size: 10 })).toThrow('JPEG')
    expect(() => validarFoto({ type: 'image/png', size: 0 })).toThrow('10 MB')
    expect(() => validarFoto({ type: 'image/webp', size: 10485761 })).toThrow('10 MB')
  })
  it('la copia local no crea una sesión ficticia', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', ''); vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
    const { clienteEditor } = await import('../src/datos')
    expect(() => clienteEditor()).toThrow('copia local es de lectura')
  })
})
