import { describe, expect, it } from 'vitest'
import { cabeceras } from '../cabeceras'

describe('cabeceras de Pages', () => {
  it('permite sensores propios y deja scripts restringidos al sitio', () => {
    const h = cabeceras()
    expect(h).toContain('magnetometer=(self)')
    expect(h).toContain('geolocation=(self)')
    expect(h).toContain("script-src 'self'")
    expect(h).toContain('https://tile.openstreetmap.org')
    expect(h).not.toContain('unsafe-eval')
    expect(h).toContain('/sw.js\n  Cache-Control: no-cache')
  })
  it('admite el origen exacto de Supabase, incluido dominio propio, sin abrir todos los dominios', () => {
    const h = cabeceras('https://sig.ejemplo.edu.bo/servicio')
    expect(h).toContain("connect-src 'self' https://sig.ejemplo.edu.bo;")
    expect(h).not.toContain('https://*')
    expect(() => cabeceras('http://base.ejemplo.edu.bo')).toThrow('HTTPS')
    expect(() => cabeceras('javascript:alert(1)')).toThrow('HTTPS')
    expect(() => cabeceras('https://usuario:clave@base.ejemplo.edu.bo')).toThrow('credenciales')
  })
})
