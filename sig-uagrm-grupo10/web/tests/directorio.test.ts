import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { preparar, type Datos } from '../src/modelo'
import { carrerasDirectorio, esOficinaCarrera, filtrarCarreras, filtrarOficinas, type Ubicacion } from '../src/directorio'

const datos = preparar(JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos)
const refs: Ubicacion[] = JSON.parse(readFileSync(new URL('../public/datos/ubicaciones.json', import.meta.url), 'utf8')).ubicaciones

describe('directorio de carreras', () => {
  it('comparte la definición de oficina con el administrador y resuelve el catálogo cuando falta tipo', () => {
    const copia = structuredClone(datos), carrera = copia.unidades.find(u => u.codigo === 'FICCT-SIS')!
    const oficina = { type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [0, 0] }, properties: { id: 900001, codigo: 'SOLO-FIXTURE', capa: 'ambiente' as const, grupo_id: 10, unidad_id: carrera.id, tipo_ambiente_id: copia.tipos.find(t => t.capa === 'ambiente' && t.codigo === 'OFICINA')!.id } }
    expect(esOficinaCarrera(copia, oficina)).toBe(true)
    expect(esOficinaCarrera(copia, { ...oficina, properties: { ...oficina.properties, tipo: 'AULA' } })).toBe(false)
    expect(esOficinaCarrera(copia, { ...oficina, properties: { ...oficina.properties, grupo_id: 7 } })).toBe(false)
    expect(esOficinaCarrera(copia, { ...oficina, properties: { ...oficina.properties, unidad_id: -1 } })).toBe(false)
  })
  it('un aula u otro ambiente de una carrera no se presenta como su oficina de dirección', () => {
    const copia = structuredClone(datos), carrera = copia.unidades.find(u => u.codigo === 'FICCT-SIS')!
    copia.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: {
      id: 999, codigo: 'AULA-SOLO-PRUEBA', capa: 'ambiente', tipo: 'AULA', grupo_id: 7, unidad_id: carrera.id, sede: 'CU',
    } })
    expect(carrerasDirectorio(copia, refs).find(c => c.unidad.id === carrera.id)?.ambientes).toHaveLength(0)
  })
  it('combina palabras y no busca el teléfono de una oficina descartada por verificación', () => {
    const copia = structuredClone(datos), carrera = copia.unidades.find(u => u.codigo === 'FICCT-SIS')!
    for (const [id, telefono, verificada] of [[998, '777001122', true], [999, '777998877', false]] as const) {
      copia.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: {
        id, codigo: `FIXTURE-${id}`, capa: 'ambiente', grupo_id: 10, tipo: 'OFICINA', unidad_id: carrera.id, sede: 'CU', telefono, verificado_en: verificada ? '2026-11-29' : null,
      } })
    }
    const listado = carrerasDirectorio(copia, refs)
    expect(filtrarCarreras(listado, 'FICCT sistemas 777998877', '', { ubicacion: 'verificada' })).toHaveLength(0)
    expect(filtrarCarreras(listado, 'FICCT sistemas 777001122', '', { ubicacion: 'verificada' })).toHaveLength(1)
    expect(filtrarOficinas(listado, '777001122 sistemas', 'FICCT').map(f => f.properties.id)).toEqual([998])
  })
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
      properties: { id: 999, codigo: 'PRUEBA-DIR', nombre: 'Solo fixture', capa: 'ambiente', grupo_id: 10, tipo: 'OFICINA', unidad_id: carrera.id, sede: 'CU' } })
    const listado = carrerasDirectorio(copia, refs)
    expect(listado.find(c => c.unidad.codigo === 'FICCT-SIS')?.ambientes).toHaveLength(1)
    expect(listado.find(c => c.unidad.codigo === 'FICCT-INF')?.ambientes).toHaveLength(0)
    expect(carrerasDirectorio(datos, refs).every(c => c.ambientes.length === 0)).toBe(true)
  })
  it('combina sede, GPS, verificación y contacto sin atribuir sede a una referencia textual', () => {
    const copia = structuredClone(datos)
    const carrera = copia.unidades.find(u => u.codigo === 'FICCT-SIS')!
    carrera.correo = 'direccion@ejemplo.invalid'
    copia.features.push({ type: 'Feature', geometry: { type: 'Point', coordinates: [-63.19, -17.77] }, properties: { id: 999, codigo: 'FIXTURE-DIR', nombre: 'Solo fixture', capa: 'ambiente', grupo_id: 10, tipo: 'OFICINA', unidad_id: carrera.id, sede: 'CU', verificado_en: '2026-11-29', telefono: '777001122', horario: 'Lunes por la tarde' } })
    const listado = carrerasDirectorio(copia, refs)
    expect(filtrarCarreras(listado, '777001122', 'FICCT', { sede: 'CU', ubicacion: 'verificada', contacto: 'correo' }).map(c => c.unidad.codigo)).toEqual(['FICCT-SIS'])
    expect(filtrarCarreras(listado, '', '', { ubicacion: 'sin' })).toHaveLength(97)
    expect(filtrarCarreras(listado, '', '', { sede: 'VALLECITO' })).toHaveLength(0)
    expect(filtrarCarreras(listado, 'San Ignacio', '').some(c => c.unidad.codigo === 'FAICHI-CP')).toBe(true)
    expect(filtrarCarreras(listado, '', '', { ubicacion: 'con' })).toHaveLength(1)
  })
})
