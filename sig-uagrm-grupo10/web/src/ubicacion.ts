import type { Datos, Elemento } from './modelo'

export function coordenadas(latitud: string, longitud: string): [number, number] | null {
  if (!latitud.trim() || !longitud.trim()) return null
  const lat = Number(latitud.trim().replace(',', '.')), lon = Number(longitud.trim().replace(',', '.'))
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lon, lat] : null
}

// Incluye el borde exterior y excluye el interior de los huecos del polígono.
function anillo(p: number[], ring: number[][]): 'borde' | 'dentro' | 'fuera' {
  let dentro = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i]
    const cruz = (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])
    if (Math.abs(cruz) < 1e-12 && p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]) && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1])) return 'borde'
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) dentro = !dentro
  }
  return dentro ? 'dentro' : 'fuera'
}
export function dentroSede(punto: [number, number], sede: Elemento): boolean {
  const g = sede.geometry
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  return polys.some(rings => {
    if (anillo(punto, rings[0]) === 'fuera') return false
    return !rings.slice(1).some(r => anillo(punto, r) === 'dentro')
  })
}
export interface NuevaOficina {
  unidadId: number; sedeId: number; edificioId: number | null; codigo: string; nombre: string
  latitud: string; longitud: string; piso: string; referencia: string; telefono: string; horario: string; verificada: boolean
}
export function prepararOficina(datos: Datos, form: NuevaOficina, idExistente?: number) {
  const unidad = datos.unidades.find(u => u.id === form.unidadId && u.tipo === 'carrera' && u.grupo_id === 10)
  if (!unidad) throw new Error('Selecciona una carrera del Grupo 10.')
  const punto = coordenadas(form.latitud, form.longitud)
  if (!punto) throw new Error('Indica latitud y longitud válidas en grados decimales WGS84.')
  const sede = datos.features.find(f => f.properties.capa === 'sede' && f.properties.id === form.sedeId)
  if (!sede || !dentroSede(punto, sede)) throw new Error('La ubicación debe estar dentro del límite de la sede seleccionada. Revisa el orden latitud/longitud y los signos negativos.')
  const codigo = form.codigo.trim().toUpperCase()
  if (!/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(codigo)) throw new Error('El código admite letras mayúsculas, números y guiones, sin espacios.')
  if (datos.features.some(f => f.properties.capa === 'ambiente' && f.properties.codigo === codigo && f.properties.id !== idExistente)) throw new Error('Ya existe una oficina con ese código. Edítala o usa un código diferente.')
  if (!form.nombre.trim()) throw new Error('Indica el nombre de la oficina.')
  const tipo = datos.tipos.find(t => t.capa === 'ambiente' && t.codigo === 'OFICINA')
  if (!tipo) throw new Error('No está disponible el tipo OFICINA. Actualiza los datos.')
  if (form.edificioId !== null && !datos.features.some(f => f.properties.capa === 'edificio' && f.properties.id === form.edificioId && f.properties.sede_id === form.sedeId)) throw new Error('El edificio debe pertenecer a la sede seleccionada.')
  const piso = form.piso.trim() === '' ? null : Number(form.piso)
  if (piso !== null && (!Number.isInteger(piso) || Math.abs(piso) > 32767)) throw new Error('El piso debe ser un número entero válido; planta baja es 0.')
  return { codigo, nombre: form.nombre.trim(), unidad_id: unidad.id, grupo_id: 10, tipo_ambiente_id: tipo.id,
    sede_id: sede.properties.id, edificio_id: form.edificioId, piso, referencia: form.referencia.trim() || null,
    telefono: form.telefono.trim() || null, horario: form.horario.trim() || null,
    geom: `SRID=4326;POINT(${punto[0]} ${punto[1]})` }
}
