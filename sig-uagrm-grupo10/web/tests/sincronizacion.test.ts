import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { reconciliarDatos } from '../src/sincronizacion'
import type { Datos } from '../src/modelo'

const datos = JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos
describe('actualización pública sin perder estado', () => {
  it('una consulta sin cambios conserva la identidad aunque cambie la fecha de consulta', () => {
    const nuevos = structuredClone(datos); nuevos.meta.generado_en = '2030-01-01T12:00:00Z'
    expect(reconciliarDatos(datos, nuevos)).toBe(datos)
  })
  it('incorpora altas, movimientos y bajas, conservando sede y elementos sin cambios', () => {
    const nuevos = structuredClone(datos)
    const base = nuevos.features.find(f => f.geometry.type === 'Point')!
    const oficina = { ...structuredClone(base), properties: { ...base.properties, id: 999999, capa: 'ambiente' as const, codigo: 'SOLO-PRUEBA' } }
    nuevos.features.push(oficina)
    const incorporados = reconciliarDatos(datos, nuevos)
    expect(incorporados.features).toContain(oficina)
    expect(incorporados.features[0]).toBe(datos.features[0])
    const movidos = structuredClone(incorporados)
    movidos.features.at(-1)!.geometry = { type: 'Point', coordinates: [0, 0] }
    const actualizado = reconciliarDatos(incorporados, movidos)
    expect(actualizado.features.at(-1)!.geometry).toEqual({ type: 'Point', coordinates: [0, 0] })
    movidos.features.pop()
    expect(reconciliarDatos(actualizado, movidos).features).toHaveLength(datos.features.length)
  })
  it('actualiza atributos y catálogos sin cambiar geometrías o unidades intactas', () => {
    const nuevos = structuredClone(datos)
    nuevos.features[0].properties.nombre = 'Nombre corregido en prueba'
    nuevos.leyenda[0].color = '#123456'
    const actualizado = reconciliarDatos(datos, nuevos)
    expect(actualizado.features[0].properties.nombre).toBe('Nombre corregido en prueba')
    expect(actualizado.features[0].geometry).toBe(datos.features[0].geometry)
    expect(actualizado.unidades).toBe(datos.unidades)
    expect(actualizado.leyenda[0].color).toBe('#123456')
  })
  it('una copia de lectura no se presenta como una conexión remota', () => {
    const copia = structuredClone(datos); copia.meta.origen = 'Copia pública de Supabase'
    expect(reconciliarDatos(datos, copia)).toBe(copia)
  })
})
