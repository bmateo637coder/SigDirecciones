import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { consultarCapas, consultaInicial, opcionesCampo, type Consulta } from '../src/consultas'
import { conCartografiaComplementaria, etiquetaReferencia, referenciasDisponibles } from '../src/referencias'
import { preparar } from '../src/modelo'
import { dentroSede } from '../src/ubicacion'
import { carrerasDirectorio, filtrarOficinas, esOficinaCarrera } from '../src/directorio'
import { coincideVerificacion, metodoVerificacion } from '../src/verificacion'
import type { Datos, Elemento, Lugar } from '../src/modelo'

const f = (capa: Lugar['capa'], id: number, props: Partial<Lugar> = {}, x = 0): Elemento => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x, 0] }, properties: { id, capa, codigo: `${capa}-${id}`, sede: 'CU', ...props } })
const d = (features: Elemento[]): Datos => ({ features, unidades: [], tipos: [], leyenda: [], meta: { origen: 'Fixture', generado_en: '' } })
const consultar = (datos: Datos, q: Partial<Consulta>) => consultarCapas(datos, 'CU', { ...consultaInicial(), ...q })

describe('consultas finales', () => {
  it('selecciona varias opciones, sin incluir nulos ni aceptar un JSON inválido', () => {
    const datos = d([f('edificio', 1, { uso: 'academico' }), f('edificio', 2, { uso: 'administrativo' }), f('edificio', 3, { uso: null })])
    const condiciones = [{ campo: 'uso', operador: 'uno_de' as const, valor: '["academico","administrativo"]' }]
    expect(consultar(datos, { capa: 'edificio', condiciones }).resultados).toHaveLength(2)
    expect(consultar(datos, { capa: 'edificio', condiciones: [{ ...condiciones[0], valor: 'academico' }] }).errores).toHaveLength(1)
  })
  it('acepta rangos inclusivos y rechaza rangos invertidos, incompletos o fechas inexistentes', () => {
    const datos = d([f('edificio', 1, { pisos: 2 }), f('edificio', 2, { pisos: 4 }), f('edificio', 3, { pisos: null })])
    const c = { campo: 'pisos', operador: 'entre' as const, valor: '2', hasta: '4' }
    expect(consultar(datos, { capa: 'edificio', condiciones: [c] }).resultados).toHaveLength(2)
    for (const hasta of ['', '1', 'NaN']) expect(consultar(datos, { capa: 'edificio', condiciones: [{ ...c, hasta }] }).errores).toHaveLength(1)
    expect(consultar(d([]), { capa: 'ambiente', condiciones: [{ campo: 'verificado_en', operador: 'igual', valor: '2026-02-31' }] }).errores).toHaveLength(1)
  })
  it('no contiene no convierte un dato desconocido en una coincidencia', () => {
    const r = consultar(d([f('edificio', 1, { nombre: 'Laboratorio' }), f('edificio', 2, { nombre: null })]), { capa: 'edificio', condiciones: [{ campo: 'nombre', operador: 'no_contiene', valor: 'oficina' }] })
    expect(r.resultados.map(f => f.properties.id)).toEqual([1])
  })
  it('cruza con alguno, ninguno o todos; todos con conjunto vacío no devuelve coincidencias', () => {
    const datos = d([f('ambiente', 1, {}, 0), f('ambiente', 2, {}, 1), f('punto_interes', 3, {}, 0), f('punto_interes', 4, {}, .00001)])
    const cruce = { capa: 'punto_interes' as const, relacion: 'cerca' as const, metros: '10', texto: '', modo: 'todas' as const, condiciones: [] }
    expect(consultar(datos, { capa: 'ambiente', cruce }).resultados.map(f => f.properties.id)).toEqual([1])
    expect(consultar(datos, { capa: 'ambiente', cruce: { ...cruce, coincidencia: 'ninguna' } }).resultados.map(f => f.properties.id)).toEqual([2])
    expect(consultar(datos, { capa: 'ambiente', cruce: { ...cruce, coincidencia: 'todas' } }).resultados.map(f => f.properties.id)).toEqual([1])
    expect(consultar(datos, { capa: 'ambiente', cruce: { ...cruce, coincidencia: 'todas', texto: 'inexistente' } }).resultados).toHaveLength(0)
  })
  it('los conteos de las opciones responden a los demás criterios', () => {
    const datos = d([f('edificio', 1, { uso: 'academico', pisos: 1 }), f('edificio', 2, { uso: 'academico', pisos: 3 })])
    expect(opcionesCampo(datos, 'CU', 'edificio', 'uso', { texto: '', modo: 'todas', condiciones: [{ campo: 'pisos', operador: 'mayor', valor: '2' }] }).find(o => o.valor === 'academico')?.cantidad).toBe(1)
  })
  it('todos en la misma capa considera otros elementos y no exige relacionarse consigo mismo', () => {
    const datos = d([f('ambiente', 1, {}, 0), f('ambiente', 2, {}, .00001)])
    const cruce = { capa: 'ambiente' as const, relacion: 'cerca' as const, metros: '10', texto: '', modo: 'todas' as const, condiciones: [], coincidencia: 'todas' as const }
    expect(consultar(datos, { capa: 'ambiente', cruce }).resultados).toHaveLength(2)
    expect(consultar(d([f('ambiente', 1)]), { capa: 'ambiente', cruce }).resultados).toHaveLength(0)
  })
})

describe('oficinas y referencias separadas', () => {
  const edificio: Elemento = { ...f('edificio', 10), geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] } }
  const datos = d([edificio])
  datos.unidades = [{ id: 30, capa: 'unidad', codigo: 'CARRERA', tipo: 'carrera', nombre: 'Carrera' }]
  const referencia = { ...f('ambiente', -30, { unidad_id: 30, unidad_codigo: 'CARRERA', edificio_id: 10, referencia_aproximada: true, tipo: 'OFICINA', grupo_id: 10 }), geometry: { type: 'Point' as const, coordinates: [.5, .5] } }
  it('identifica la simulación, impide verificarla y la reemplaza al recibir GPS real', () => {
    const simulada = { ...referencia, properties: { ...referencia.properties, dato_simulado: true, verificado_en: '2026-12-03' } }
    const [visible] = referenciasDisponibles(datos, [simulada])
    expect(visible.properties.verificado_en).toBeNull()
    expect(visible.properties.dato_simulado).toBe(true)
    expect(etiquetaReferencia(visible.properties)).toBe('Ver ubicación en el mapa')
    expect(esOficinaCarrera(datos, visible)).toBe(false)
    expect(referenciasDisponibles({ ...datos, features: [edificio, f('ambiente', 1, { unidad_id: 30, tipo: 'OFICINA', grupo_id: 10 })] }, [simulada])).toHaveLength(0)
  })
  it('conserva una referencia interior y la elimina al registrar GPS real o cambiar el polígono', () => {
    expect(referenciasDisponibles(datos, [referencia])).toHaveLength(1)
    expect(referenciasDisponibles({ ...datos, features: [edificio, f('ambiente', 1, { unidad_id: 30, tipo: 'OFICINA', grupo_id: 10 })] }, [referencia])).toHaveLength(0)
    expect(referenciasDisponibles(datos, [{ ...referencia, geometry: { type: 'Point', coordinates: [2, 2] } }])).toHaveLength(0)
    expect(esOficinaCarrera(datos, referencia)).toBe(false)
  })
  it('verifica el interior del edificio y de la sede sin convertirlo en comprobación de campo', () => {
    const sede = { ...edificio, properties: { ...edificio.properties, id: 100, capa: 'sede' as const, codigo: 'CU' } }
    const bloque = { ...edificio, properties: { ...edificio.properties, sede_id: 100 } }
    const [r] = referenciasDisponibles({ ...datos, features: [sede, bloque] }, [referencia])
    expect(metodoVerificacion(r.properties)).toBe('cartografia')
    expect(r.properties.verificado_en).toBeNull()
    expect(coincideVerificacion(r.properties, 'validada')).toBe(true)
    expect(coincideVerificacion(r.properties, 'cartografica')).toBe(true)
    expect(coincideVerificacion(r.properties, 'verificada')).toBe(false)
    expect(coincideVerificacion(r.properties, 'pendiente')).toBe(false)
    const [sinSede] = referenciasDisponibles({ ...datos, features: [bloque] }, [r])
    expect(metodoVerificacion(sinSede.properties)).toBe('pendiente')
    expect(sinSede.properties.interior_sede_validado).toBe(false)
    expect(metodoVerificacion({ ...r.properties, verificado_en: '2026-12-03', interior_sede_validado: false })).toBe('pendiente')
    expect(metodoVerificacion({ ...r.properties, interior_sede_validado: 'true' })).toBe('pendiente')
    const gps = { ...r.properties, referencia_aproximada: false, verificado_en: '2026-12-03' }
    expect(metodoVerificacion(gps)).toBe('campo')
    expect(coincideVerificacion(gps, 'validada')).toBe(true)
    expect(coincideVerificacion(gps, 'cartografica')).toBe(false)
  })
  it('consulta el método cartográfico por atributos sin inventar una fecha de campo', () => {
    const referenciaValidada = { ...referencia, properties: { ...referencia.properties, interior_edificio_validado: true, interior_sede_validado: true, verificado_en: null } }
    const copia = { ...datos, features: [referenciaValidada] }
    expect(consultar(copia, { capa: 'ambiente', condiciones: [{ campo: 'metodo_verificacion', operador: 'igual', valor: 'cartografia' }] }).resultados).toHaveLength(1)
    expect(consultar(copia, { capa: 'ambiente', condiciones: [{ campo: 'verificado_en', operador: 'con', valor: '' }] }).resultados).toHaveLength(0)
  })
  it('conserva una referencia documentada en otra sede sin sustituir el GPS y la retira al registrar esa ubicación', () => {
    const gps = f('ambiente', 501, { unidad_id: 30, tipo: 'OFICINA', grupo_id: 10, edificio_id: 99 }, 2)
    const adicional = { ...referencia, properties: { ...referencia.properties, id: -900000, referencia_adicional_documentada: true } }
    const copia = { ...datos, features: [edificio, gps] }
    const antes = JSON.stringify(copia)
    const [r] = referenciasDisponibles(copia, [adicional])
    expect(r.properties.id).toBe(-900000)
    expect(JSON.stringify(copia)).toBe(antes)
    expect(referenciasDisponibles(copia, [referencia])).toHaveLength(0)
    expect(referenciasDisponibles({ ...copia, features: [...copia.features, { ...gps, geometry: referencia.geometry, properties: { ...gps.properties, id: 502, edificio_id: 10 } }] }, [adicional])).toHaveLength(0)
    expect(referenciasDisponibles(datos, [adicional, adicional])).toHaveLength(1)
  })
  it('combina edificio, rango de piso, teléfono y estado sin inventar pisos desconocidos', () => {
    const copia = { ...datos, features: [f('sede', 100, { codigo: 'CU' }), edificio, f('ambiente', 1, { unidad_id: 30, tipo: 'OFICINA', grupo_id: 10, edificio_id: 10, piso: 0, telefono: '123', verificado_en: '2026-12-03' }), f('ambiente', 2, { unidad_id: 30, tipo: 'OFICINA', grupo_id: 10, piso: null })] }
    const carreras = carrerasDirectorio(copia, [])
    expect(filtrarOficinas(carreras, '', '', { edificio: '10', pisoMin: '0', pisoMax: '1', contacto: 'telefono', ubicacion: 'verificada' }).map(f => f.properties.id)).toEqual([1])
    expect(filtrarOficinas(carreras, '', '', { ubicacion: 'pendiente' }).map(f => f.properties.id)).toEqual([2])
  })
})

describe('cobertura de las facultades complementarias', () => {
  const base = preparar(JSON.parse(readFileSync(new URL('../public/datos/campus.json', import.meta.url), 'utf8')) as Datos)
  const archivo = JSON.parse(readFileSync(new URL('../public/datos/referencias-modulos.json', import.meta.url), 'utf8')) as { features: Elemento[]; capas_complementarias: Elemento[] }
  it('incorpora siete sedes y ubica las 50 carreras nuevas dentro de edificios, sin modificar la base', () => {
    const copia = JSON.stringify(base)
    const datos = conCartografiaComplementaria(base, archivo.capas_complementarias)
    const referencias = referenciasDisponibles(datos, archivo.features).filter(f => Number(f.properties.edificio_id) < -10000)
    expect(datos.features.filter(f => f.properties.capa === 'sede')).toHaveLength(10)
    expect(referencias).toHaveLength(50)
    expect(new Set(referencias.map(f => f.properties.unidad_id)).size).toBe(50)
    expect(JSON.stringify(base)).toBe(copia)
    for (const f of referencias) {
      const edificio = datos.features.find(e => e.properties.capa === 'edificio' && e.properties.id === f.properties.edificio_id)!
      const sede = datos.features.find(e => e.properties.capa === 'sede' && e.properties.id === f.properties.sede_id)!
      expect(f.geometry.type).toBe('Point')
      if (f.geometry.type !== 'Point') throw new Error('Se esperaba punto')
      expect(dentroSede(f.geometry.coordinates as [number, number], edificio)).toBe(true)
      expect(dentroSede(f.geometry.coordinates as [number, number], sede)).toBe(true)
      expect(f.properties.verificado_en).toBeNull()
      expect(metodoVerificacion(f.properties)).toBe('cartografia')
    }
  })
  it('prefiere la sede real por código, remapea sus edificios y no duplica las capas al actualizar', () => {
    const original = archivo.capas_complementarias.find(f => f.properties.capa === 'sede')!
    const sede = { ...original, properties: { ...original.properties, id: 99000 } }
    const datos = conCartografiaComplementaria({ ...base, features: [...base.features, sede] }, archivo.capas_complementarias)
    expect(datos.features.filter(f => f.properties.capa === 'sede' && f.properties.codigo === sede.properties.codigo)).toHaveLength(1)
    const edificio = datos.features.find(f => f.properties.capa === 'edificio' && f.properties.codigo.startsWith(`${sede.properties.codigo}-`))!
    expect(edificio.properties.sede_id).toBe(99000)
    expect(conCartografiaComplementaria(datos, archivo.capas_complementarias).features).toHaveLength(datos.features.length)
  })
})
