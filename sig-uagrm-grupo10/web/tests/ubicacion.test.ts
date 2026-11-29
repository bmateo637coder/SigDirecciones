import { describe, expect, it } from 'vitest'
import { coordenadas, dentroSede, prepararOficina, type NuevaOficina } from '../src/ubicacion'
import type { Datos, Elemento } from '../src/modelo'

const sede: Elemento = { type: 'Feature', properties: { id: 1, codigo: 'TEST', capa: 'sede' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]]] } }
const datos: Datos = { meta: { origen: 'fixture aislado', generado_en: '' }, features: [sede], unidades: [{ id: 1, codigo: 'TEST-SIS', nombre: 'Carrera de prueba', capa: 'unidad', tipo: 'carrera', grupo_id: 10 }], leyenda: [], tipos: [{ capa: 'ambiente', id: 2, codigo: 'OFICINA' }] }
const form: NuevaOficina = { unidadId: 1, sedeId: 1, edificioId: null, codigo: 'TEST-DIR', nombre: 'Oficina de prueba', latitud: '2', longitud: '3', piso: '0', referencia: '', telefono: '', horario: '', verificada: false }
describe('registro de oficinas con GPS', () => {
  it('distingue latitud y longitud, admite coma decimal y rechaza vacío, UTM y valores inválidos', () => {
    expect(coordenadas('-17,77', '-63,19')).toEqual([-63.19, -17.77])
    for (const p of [['', '1'], [' ', '1'], ['NaN', '0'], ['Infinity', '1'], ['99', '1'], ['8000000', '500000'], ['-17', '-190']]) expect(coordenadas(...p as [string, string])).toBeNull()
  })
  it('respeta los polígonos reales, los huecos y los bordes de sede', () => {
    expect(dentroSede([2, 2], sede)).toBe(true)
    expect(dentroSede([0, 0], sede)).toBe(true)
    expect(dentroSede([5, 5], sede)).toBe(false)
    expect(dentroSede([4, 5], sede)).toBe(true)
    expect(dentroSede([11, 5], sede)).toBe(false)
    expect(dentroSede([2, 2], { ...sede, geometry: { type: 'MultiPolygon', coordinates: [(sede.geometry as GeoJSON.Polygon).coordinates] } })).toBe(true)
  })
  it('genera un ambiente vinculado a la carrera sin geometría en unidad ni verificación automática', () => {
    expect(prepararOficina(datos, form)).toMatchObject({ codigo: 'TEST-DIR', unidad_id: 1, grupo_id: 10, sede_id: 1, tipo_ambiente_id: 2, geom: 'SRID=4326;POINT(3 2)', piso: 0 })
    expect(prepararOficina(datos, form)).not.toHaveProperty('verificado_en')
  })
  it('rechaza ubicaciones externas o huecos, otro grupo, duplicados, edificio ajeno y piso fraccionario', () => {
    for (const f of [{ latitud: '50' }, { latitud: '5', longitud: '5' }, { unidadId: 999 }, { codigo: 'CODIGO CON ESPACIO' }, { edificioId: 999 }, { piso: '0.5' }]) expect(() => prepararOficina(datos, { ...form, ...f })).toThrow()
    const copia = structuredClone(datos)
    copia.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [3, 2] }, properties: { capa: 'ambiente', id: 1, codigo: form.codigo } })
    expect(() => prepararOficina(copia, form)).toThrow('Ya existe')
    copia.unidades[0].grupo_id = 9
    expect(() => prepararOficina(copia, form)).toThrow('Grupo 10')
  })
  it('permite corregir una oficina existente conservando su código, pero no reutilizar el de otra', () => {
    const copia = structuredClone(datos)
    copia.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [3, 2] }, properties: { capa: 'ambiente', id: 7, codigo: form.codigo } })
    expect(prepararOficina(copia, form, 7).codigo).toBe(form.codigo)
    expect(() => prepararOficina(copia, form, 8)).toThrow('Ya existe')
  })
})
