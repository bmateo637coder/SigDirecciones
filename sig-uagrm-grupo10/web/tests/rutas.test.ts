import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { preparar, type Datos, type Elemento } from '../src/modelo'
import { rutaLocal, extremoResultado, type SolicitudRuta, type RutaCalculada } from '../src/rutas'

const raw = JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
const datos = preparar(raw)
interface Caso extends SolicitudRuta { nombre: string; extra_features: Elemento[]; vias_accesibles_prueba: string[]; resultado?: RutaCalculada; error?: string }
const fixture = JSON.parse(readFileSync(new URL('./fixtures/rutas-postgis.json', import.meta.url), 'utf8')) as { casos: Caso[] }

describe('rutas locales contrastadas con public.ruta() de PostgreSQL', () => {
  for (const c of fixture.casos) it(c.nombre, () => {
    const copia = preparar({ ...structuredClone(raw), features: [...raw.features, ...c.extra_features] })
    copia.features = copia.features.map(f => c.vias_accesibles_prueba.includes(f.properties.codigo) ? { ...f, properties: { ...f.properties, accesible: true } } : f)
    if (c.error) { expect(() => rutaLocal(copia, c)).toThrow(c.error); return }
    const actual = rutaLocal(copia, c)
    const expected = c.resultado!
    expect(Math.abs(actual.longitud_m - Number(expected.longitud_m))).toBeLessThanOrEqual(0.2)
    expect(Math.abs(actual.tiempo_segundos - Number(expected.tiempo_segundos))).toBeLessThanOrEqual(0.2)
    expect(actual.geojson.coordinates[0]).toEqual([c.origen.lon, c.origen.lat])
    expect(actual.geojson.coordinates.at(-1)).toEqual([c.destino.lon, c.destino.lat])
    expect(actual.puntos_interes.map(p => p.codigo)).toEqual(expected.puntos_interes.map(p => p.codigo))
    for (let i = 0; i < actual.puntos_interes.length; i++) expect(Math.abs(actual.puntos_interes[i].distancia_ruta_m - expected.puntos_interes[i].distancia_ruta_m)).toBeLessThanOrEqual(0.1)
    expect(actual.advertencias).toEqual(expected.advertencias)
    if (c.nombre.includes('vértices')) {
      const clean = expected.geojson.coordinates.filter((p, i, all) => !i || Math.abs(p[0] - all[i - 1][0]) > 1e-8 || Math.abs(p[1] - all[i - 1][1]) > 1e-8)
      expect(actual.geojson.coordinates).toHaveLength(clean.length)
      actual.geojson.coordinates.forEach((p, i) => { expect(p[0]).toBeCloseTo(clean[i][0], 8); expect(p[1]).toBeCloseTo(clean[i][1], 8) })
    }
  })
  it('no fabrica una coordenada para una carrera sin ambiente', () => {
    const u = datos.unidades.find(u => u.codigo === 'FICCT-SIS')!
    expect(extremoResultado(datos, { capa: 'unidad', id: u.id, codigo: u.codigo, texto_resultado: u.nombre!, tipo: 'carrera', edificio: null, sede: null, lon: null, lat: null, relevancia: 100 })).toBeNull()
  })
  it('valida rangos antes de recorrer el grafo', () => {
    const c = fixture.casos[0]
    expect(() => rutaLocal(datos, { ...c, radio: NaN })).toThrow('radio')
    expect(() => rutaLocal(datos, { ...c, origen: { ...c.origen, lon: Infinity } })).toThrow('Coordenadas')
  })
})
