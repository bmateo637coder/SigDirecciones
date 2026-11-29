import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { preparar, type Datos } from '../src/modelo'
import { carrerasDirectorio, filtrarCarreras, type Ubicacion } from '../src/directorio'

const datos = preparar(JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos)
const refs: Ubicacion[] = JSON.parse(readFileSync(new URL('../public/datos/ubicaciones.json', import.meta.url), 'utf8')).ubicaciones

describe('directorio de carreras', () => {
  it('incluye 98 carreras, 18 facultades y conserva las localidades sin puntos inventados', () => {
    const listado = carrerasDirectorio(datos, refs)
    expect(listado).toHaveLength(98)
    expect(new Set(listado.map(c => c.facultad?.codigo)).size).toBe(18)
    expect(listado.every(c => c.ambientes.length === 0)).toBe(true)
    expect(listado.find(c => c.unidad.codigo === 'FAICHI-CP')?.referencia?.ubicacion).toBe('San Ignacio de Velasco')
    expect(listado.find(c => c.unidad.codigo === 'FICCT-SIS')?.referencia?.ubicacion).toBe('M236 · CU')
    expect(listado.filter(c => c.referencia?.pendiente)).toHaveLength(15)
  })
  it('filtra por facultad, nombre sin tildes y responsable', () => {
    const listado = carrerasDirectorio(datos, refs)
    expect(filtrarCarreras(listado, '', 'FICCT')).toHaveLength(4)
    expect(filtrarCarreras(listado, 'sistemas', 'FICCT')[0].unidad.codigo).toBe('FICCT-SIS')
    expect(filtrarCarreras(listado, 'ingenieria', 'FICCT').length).toBeGreaterThan(0)
    const conResponsable = listado.find(c => typeof c.unidad.responsable === 'string')!
    expect(filtrarCarreras(listado, String(conResponsable.unidad.responsable), '').some(c => c.unidad.codigo === conResponsable.unidad.codigo)).toBe(true)
    expect(filtrarCarreras(listado, 'sin-coincidencias-xyz', '')).toEqual([])
  })
  it('solo muestra ambientes realmente vinculados, sin asociar un edificio por su nombre', () => {
    const copia = structuredClone(datos)
    const carrera = copia.unidades.find(u => u.codigo === 'FICCT-SIS')!
    copia.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [-63.19, -17.77] },
      properties: { id: 999, codigo: 'PRUEBA-DIR', nombre: 'Solo fixture', capa: 'ambiente', unidad_id: carrera.id, sede: 'CU' } })
    const listado = carrerasDirectorio(copia, refs)
    expect(listado.find(c => c.unidad.codigo === 'FICCT-SIS')?.ambientes).toHaveLength(1)
    expect(listado.find(c => c.unidad.codigo === 'FICCT-INF')?.ambientes).toHaveLength(0)
    expect(carrerasDirectorio(datos, refs).every(c => c.ambientes.length === 0)).toBe(true)
  })
  it('combina sede, GPS, verificación y contacto sin atribuir sede a una referencia textual', () => {
    const copia = structuredClone(datos)
    const carrera = copia.unidades.find(u => u.codigo === 'FICCT-SIS')!
    carrera.correo = 'direccion@ejemplo.invalid'
    copia.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [-63.19, -17.77] }, properties: { id: 999, codigo: 'FIXTURE-DIR', nombre: 'Solo fixture', capa: 'ambiente', unidad_id: carrera.id, sede: 'CU', verificado_en: '2026-11-29', telefono: '777001122', horario: 'Lunes por la tarde' } })
    const listado = carrerasDirectorio(copia, refs)
    expect(filtrarCarreras(listado, '777001122', 'FICCT', { sede: 'CU', ubicacion: 'verificada', contacto: 'correo' }).map(c => c.unidad.codigo)).toEqual(['FICCT-SIS'])
    expect(filtrarCarreras(listado, '', '', { ubicacion: 'sin' })).toHaveLength(97)
    expect(filtrarCarreras(listado, '', '', { sede: 'VALLECITO' })).toHaveLength(0)
    expect(filtrarCarreras(listado, 'San Ignacio', '').some(c => c.unidad.codigo === 'FAICHI-CP')).toBe(true)
    expect(filtrarCarreras(listado, '', '', { ubicacion: 'con' })).toHaveLength(1)
  })
})
