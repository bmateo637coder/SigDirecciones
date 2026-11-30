import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Geometry } from 'geojson'
import { preparar, type Datos, type Elemento, type Lugar } from '../src/modelo'
import { claveLugar, consultaInicial, consultarCapas, opcionesCampo, resumenConsulta, visibleEnConsulta, type Consulta } from '../src/consultas'
import { relacionadas } from '../src/geometriaConsulta'

const punto = (x: number, y = 0): Geometry => ({ type: 'Point', coordinates: [x, y] })
const poligono = (x: number, y: number, ancho = .002): Geometry => ({ type: 'Polygon', coordinates: [[[x, y], [x + ancho, y], [x + ancho, y + ancho], [x, y + ancho], [x, y]]] })
const f = (capa: Lugar['capa'], id: number, props: Partial<Lugar> = {}, geometry = punto(0)): Elemento => ({ type: 'Feature', geometry, properties: { capa, id, codigo: `${capa}-${id}`, sede: 'CU', ...props } })
const datos = (features: Elemento[]): Datos => ({ features, unidades: [], leyenda: [], tipos: [], meta: { origen: 'Fixture, no producción', generado_en: '2026-11-30' } })
const q = (cambios: Partial<Consulta>): Consulta => ({ ...consultaInicial(), ...cambios })
const ids = (d: Datos, consulta: Consulta) => consultarCapas(d, 'CU', consulta).resultados.map(x => claveLugar(x.properties))

describe('consulta pública de atributos', () => {
  it('combina texto sin tildes, múltiples palabras y sede sin mutar los datos', () => {
    const d = datos([f('edificio', 1, { nombre: 'Edificio Académico', alias: ['Sistemas'] }), f('edificio', 2, { nombre: 'Edificio Académico', sede: 'CAMPUS' })])
    const original = JSON.stringify(d)
    expect(ids(d, q({ capa: 'edificio', texto: 'academico sistemas' }))).toEqual(['edificio:1'])
    expect(JSON.stringify(d)).toBe(original)
  })
  it('distingue falso, cero y desconocido incluso para desigualdad', () => {
    const d = datos([f('edificio', 1, { ascensor: true, pisos: 2 }), f('edificio', 2, { ascensor: false, pisos: 0 }), f('edificio', 3, { ascensor: null, pisos: null })])
    expect(ids(d, q({ capa: 'edificio', condiciones: [{ campo: 'ascensor', operador: 'igual', valor: 'false' }] }))).toEqual(['edificio:2'])
    expect(ids(d, q({ capa: 'edificio', condiciones: [{ campo: 'ascensor', operador: 'distinto', valor: 'true' }] }))).toEqual(['edificio:2'])
    expect(ids(d, q({ capa: 'edificio', condiciones: [{ campo: 'ascensor', operador: 'sin', valor: '' }] }))).toEqual(['edificio:3'])
    expect(ids(d, q({ capa: 'edificio', condiciones: [{ campo: 'pisos', operador: 'igual', valor: '0' }] }))).toEqual(['edificio:2'])
  })
  it('evalúa Y/O y rangos numéricos, sin comparar números alfabéticamente', () => {
    const d = datos([f('edificio', 1, { pisos: 2 }), f('edificio', 2, { pisos: 10 }), f('edificio', 3, { pisos: 1 })])
    const consulta = q({ capa: 'edificio', condiciones: [{ campo: 'pisos', operador: 'mayor', valor: '2' }, { campo: 'pisos', operador: 'menor', valor: '5' }] })
    expect(ids(d, consulta)).toEqual(['edificio:1'])
    expect(ids(d, { ...consulta, modo: 'alguna' })).toHaveLength(3)
    expect(resumenConsulta({ ...consulta, texto: 'Sistemas', modo: 'alguna' })).toContain('«Sistemas» y (Número de pisos es mayor o igual a 2 o Número de pisos es menor o igual a 5)')
  })
  it('compara días de verificación aunque el dato sea un timestamp', () => {
    const d = datos([f('ambiente', 1, { verificado_en: '2026-11-30T10:05:00Z' }), f('ambiente', 2)])
    expect(ids(d, q({ capa: 'ambiente', condiciones: [{ campo: 'verificado_en', operador: 'igual', valor: '2026-11-30' }] }))).toEqual(['ambiente:1'])
  })
  it('valida valores pendientes, operadores incompatibles y distancia finita acotada', () => {
    const d = datos([f('edificio', 1)])
    for (const condicion of [{ campo: 'pisos', operador: 'igual' as const, valor: '' }, { campo: 'pisos', operador: 'igual' as const, valor: 'NaN' }, { campo: 'ascensor', operador: 'contiene' as const, valor: 'true' }]) {
      const r = consultarCapas(d, 'CU', q({ capa: 'edificio', condiciones: [condicion] }))
      expect(r.errores.length).toBeGreaterThan(0); expect(r.resultados).toHaveLength(0)
    }
    for (const metros of ['', 'NaN', '-1', '1001', 'Infinity']) {
      expect(consultarCapas(d, 'CU', q({ cruce: { capa: 'via', relacion: 'cerca', metros, condiciones: [], modo: 'todas', texto: '' } })).errores.length).toBeGreaterThan(0)
    }
  })
  it('obtiene facultad recorriendo los vínculos, con protección de ciclos', () => {
    const d = datos([f('ambiente', 1, { unidad_id: 10 }), f('ambiente', 2, { unidad_id: 11 })])
    d.unidades = [{ id: 9, codigo: 'FICCT', tipo: 'facultad', capa: 'unidad' }, { id: 10, codigo: 'SIS', padre_id: 9, capa: 'unidad' }, { id: 11, codigo: 'CICLO', padre_id: 11, capa: 'unidad' }]
    expect(ids(d, q({ capa: 'ambiente', condiciones: [{ campo: 'facultad', operador: 'igual', valor: 'FICCT' }] }))).toEqual(['ambiente:1'])
  })
  it('ofrece tipos del catálogo con cero registros y conteos por sede', () => {
    const d = datos([f('punto_interes', 1, { tipo: 'ENTRADA' }), f('punto_interes', 2, { tipo: 'ENTRADA', sede: 'CAMPUS' })])
    d.leyenda = ['ENTRADA', 'EXTINTOR'].map(tipo => ({ tipo, capa: 'punto_interes', nombre: tipo, categoria: 'servicio', color: '#fff', icono: '', orden: 1 }))
    expect(opcionesCampo(d, 'CU', 'punto_interes', 'tipo').map(o => [o.valor, o.cantidad])).toEqual([['ENTRADA', 1], ['EXTINTOR', 0]])
  })
})

describe('cruce entre capas y resultados cartográficos', () => {
  const cruce = { capa: 'edificio' as const, relacion: 'edificio' as const, metros: '100', texto: '', modo: 'todas' as const, condiciones: [{ campo: 'ascensor', operador: 'igual' as const, valor: 'true' }] }
  it('relaciona oficinas por FK de edificio, nunca por nombre ni por IDs de otra capa', () => {
    const d = datos([f('edificio', 1, { ascensor: true }), f('edificio', 2, { ascensor: false }), f('ambiente', 1, { edificio_id: 2 }), f('ambiente', 2, { edificio_id: 1 }), f('ambiente', 3, { edificio: 'edificio-1' })])
    expect(ids(d, q({ capa: 'ambiente', cruce }))).toEqual(['ambiente:2'])
  })
  it('las condiciones de la otra capa deben cumplirse en un mismo registro', () => {
    const d = datos([f('edificio', 1, { ascensor: true, pisos: 1 }), f('edificio', 2, { ascensor: false, pisos: 5 }), f('ambiente', 1, { edificio_id: 1 })])
    expect(ids(d, q({ capa: 'ambiente', cruce: { ...cruce, condiciones: [...cruce.condiciones, { campo: 'pisos', operador: 'mayor', valor: '2' }] } }))).toHaveLength(0)
  })
  it('una referencia vacía o de otra sede no produce coincidencias', () => {
    const d = datos([f('edificio', 1, { ascensor: true, sede: 'CAMPUS' }), f('ambiente', 1, { edificio_id: 1 })])
    expect(ids(d, q({ capa: 'ambiente', cruce }))).toHaveLength(0)
  })
  it('se actualiza al cambiar atributos, geometría o eliminar registros sin cambiar la consulta', () => {
    const d = datos([f('edificio', 1, { ascensor: false }), f('ambiente', 1, { edificio_id: 1 })]), consulta = q({ capa: 'ambiente', cruce })
    expect(ids(d, consulta)).toHaveLength(0)
    d.features[0].properties.ascensor = true
    expect(ids(d, consulta)).toEqual(['ambiente:1'])
    d.features = d.features.slice(1)
    expect(ids(d, consulta)).toHaveLength(0)
  })
  it('filtra solo la capa consultada, preserva contexto y usa claves compuestas', () => {
    const d = datos([f('edificio', 1, { pisos: 2 }), f('edificio', 2, { pisos: 1 }), f('via', 1), f('sede', 1)])
    const consulta = q({ capa: 'edificio', condiciones: [{ campo: 'pisos', operador: 'mayor', valor: '2' }] }), r = consultarCapas(d, 'CU', consulta), keys = new Set(r.resultados.map(f => claveLugar(f.properties)))
    expect(d.features.filter(f => visibleEnConsulta(f.properties, consulta, r, keys)).map(f => f.properties.capa)).toEqual(['edificio', 'via', 'sede'])
    expect(d.features.filter(f => visibleEnConsulta(f.properties, { ...consulta, solo: true }, r, keys)).map(f => f.properties.capa)).toEqual(['edificio', 'sede'])
  })
  it('funciona con los atributos y geometrías de la copia real y termina en tiempo razonable', () => {
    const real = preparar(JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos)
    const inicio = performance.now()
    const r = consultarCapas(real, 'CU', q({ capa: 'via', cruce: { capa: 'punto_interes', relacion: 'cerca', metros: '100', texto: '', modo: 'todas', condiciones: [{ campo: 'tipo', operador: 'igual', valor: 'ENTRADA' }] } }))
    expect(r.errores).toEqual([]); expect(r.referencias).toHaveLength(1)
    expect(r.resultados.length).toBeGreaterThan(0); expect(r.resultados.length).toBeLessThan(r.total)
    expect(performance.now() - inicio).toBeLessThan(2000)
  })
})

describe('relación espacial con geometrías completas', () => {
  it('mide hasta el borde del polígono, aunque su centro esté lejos', () => {
    expect(relacionadas(punto(.01005, .005), poligono(0, 0, .01), 10)).toBe(true)
    expect(relacionadas(punto(.01005, .005), poligono(0, 0, .01), 1)).toBe(false)
  })
  it('intersección incluye interiores y segmentos que se cruzan sin vértices compartidos', () => {
    expect(relacionadas(punto(.001, .001), poligono(0, 0), 0)).toBe(true)
    expect(relacionadas({ type: 'LineString', coordinates: [[0, 0], [.002, .002]] }, { type: 'LineString', coordinates: [[0, .002], [.002, 0]] }, 0)).toBe(true)
  })
  it('respeta huecos de polígonos y puntos próximos en metros', () => {
    const g: Geometry = { type: 'Polygon', coordinates: [[[0, 0], [.01, 0], [.01, .01], [0, .01], [0, 0]], [[.002, .002], [.002, .008], [.008, .008], [.008, .002], [.002, .002]]] }
    expect(relacionadas(punto(.005, .005), g, 0)).toBe(false)
    expect(relacionadas(punto(0), punto(.0001), 12)).toBe(true)
    expect(relacionadas(punto(0), punto(.0001), 10)).toBe(false)
  })
})
