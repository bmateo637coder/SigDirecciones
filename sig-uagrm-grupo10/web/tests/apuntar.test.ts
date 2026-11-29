import { describe, expect, it } from 'vitest'
import { Geodesic } from 'geographiclib-geodesic'
import { readFileSync } from 'node:fs'
import { cercanosLocal, cono, rumboEvento } from '../src/apuntar'
import type { Datos } from '../src/modelo'

const datos = JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const sql = JSON.parse(readFileSync(new URL('./fixtures/apuntar-postgis.json', import.meta.url), 'utf8')) as { features: Datos['features']; casos: { nombre: string; posicion: { lon: number; lat: number; precision: number }; rumbo: number | null; apertura: number; radio: number; resultado: { codigo: string; distancia_m: number; rumbo_relativo: number | null }[] }[] }
describe('brújula y búsqueda direccional', () => {
  it('rechaza alpha relativo y usa rumbo absoluto, iOS y orientación de pantalla', () => {
    expect(rumboEvento({ absolute: false, alpha: 90 })).toBeNull()
    expect(rumboEvento({ absolute: true, alpha: 90 })).toBe(270)
    expect(rumboEvento({ absolute: false, alpha: 15, webkitCompassHeading: 350 }, 90)).toBe(80)
    expect(rumboEvento({ absolute: false, alpha: 0, webkitCompassHeading: 10, webkitCompassAccuracy: -1 })).toBeNull()
  })
  it('el único punto real aparece cerca, sin inventar oficinas ni usar edificios', () => {
    const f = datos.features.find(f => f.properties.capa === 'punto_interes')!
    if (f.geometry.type !== 'Point') throw new Error('La entrada debe ser Point')
    const [lon, lat] = f.geometry.coordinates, p = { lon, lat, precision: 5 }
    expect(cercanosLocal(datos, p, null).map(p => p.codigo)).toEqual([f.properties.codigo])
    expect(cercanosLocal(datos, { lon: 0, lat: 0, precision: 1 }, null)).toHaveLength(0)
    const o = Geodesic.WGS84.Direct(lat, lon, 180, 40)
    const desde = { lon: o.lon2!, lat: o.lat2!, precision: 5 }
    expect(cercanosLocal(datos, desde, 359)[0].distancia_m).toBeCloseTo(40, 2)
    expect(cercanosLocal(datos, desde, 180)).toHaveLength(0)
    expect(cercanosLocal(datos, desde, null)).toHaveLength(1)
  })
  it('dibuja un cono de 80 m y conserva el cierre del polígono al cruzar el norte', () => {
    const p = { lon: -63.2, lat: -17.77, precision: 4 }, ring = cono(p, 359).coordinates[0]
    expect(ring[0]).toEqual(ring.at(-1))
    for (const [lon, lat] of ring.slice(1, -1)) expect(Geodesic.WGS84.Inverse(p.lat, p.lon, lat, lon).s12).toBeCloseTo(80, 4)
  })
  for (const c of sql.casos) it(`coincide con PostGIS: ${c.nombre}`, () => {
    const resultado = cercanosLocal({ ...datos, features: sql.features }, c.posicion, c.rumbo, c.apertura, c.radio)
    expect(resultado.map(r => r.codigo)).toEqual(c.resultado.map(r => r.codigo))
    resultado.forEach((r, i) => {
      expect(r.distancia_m).toBeCloseTo(c.resultado[i].distancia_m, 3)
      if (c.rumbo === null) expect(r.rumbo_relativo).toBeNull()
      else expect(r.rumbo_relativo).toBeCloseTo(c.resultado[i].rumbo_relativo!, 3)
    })
  })
})
