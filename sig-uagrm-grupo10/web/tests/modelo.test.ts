import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buscarLocal, preparar, esUrlSegura, type Datos } from '../src/modelo'

const datos = preparar(JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos)
describe('datos espaciales del proyecto', () => {
  it('conserva únicamente la infraestructura aceptada y las 98 carreras sin oficinas ficticias', () => {
    expect(datos.features).toHaveLength(926)
    expect(datos.features.filter(f => f.properties.capa === 'via')).toHaveLength(690)
    expect(datos.features.filter(f => f.properties.capa === 'ambiente')).toHaveLength(0)
    expect(datos.unidades.filter(u => u.tipo === 'carrera')).toHaveLength(98)
    expect(datos.features.filter(f => f.properties.capa === 'sede').map(f => f.properties.codigo).sort()).toEqual(['CAMPUS', 'CU', 'VALLECITO'])
  })
  it('obtiene color e icono de la leyenda, incluso para tipos nuevos', () => {
    const f = datos.features.find(f => f.properties.capa === 'area')!
    const l = datos.leyenda.find(l => l.capa === 'area' && l.tipo === f.properties.tipo)!
    expect(f.properties.color).toEqual(l.color)
    expect(f.properties.icono).toEqual(l.icono)
    const copia = structuredClone(datos)
    copia.leyenda = copia.leyenda.map(l => l.tipo === f.properties.tipo ? { ...l, color: '#012345', icono: 'nuevo-icono' } : l)
    const cambiado = preparar(copia).features.find(x => x.properties.codigo === f.properties.codigo)!
    expect(cambiado.properties.color).toEqual('#012345')
    expect(cambiado.properties.icono).toEqual('nuevo-icono')
  })
  it('busca sin tildes y deja las carreras sin coordenada', () => {
    const matches = buscarLocal(datos, 'ingenieria')
    expect(matches.length).toBeGreaterThan(0)
    const carrera = matches.find(r => r.capa === 'unidad')!
    expect(carrera.lon).toBeNull()
    expect(carrera.lat).toBeNull()
    expect(carrera.sede).toBeNull()
  })
  it('prioriza código exacto y no fabrica resultados vacíos', () => {
    expect(buscarLocal(datos, 'CU-E001')[0].codigo).toBe('CU-E001')
    expect(buscarLocal(datos, '')).toEqual([])
    expect(buscarLocal(datos, 'sin-coincidencias-xyz')).toEqual([])
  })
  it('rechaza esquemas ejecutables en enlaces', () => {
    expect(esUrlSegura('javascript:alert(1)')).toBe(false)
    expect(esUrlSegura('data:text/html,prueba')).toBe(false)
    expect(esUrlSegura('https://uagrm.edu.bo')).toBe(true)
  })
})
