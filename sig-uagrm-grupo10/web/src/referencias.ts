import { preparar, type Datos, type Elemento, type Lugar } from './modelo'
import { dentroSede } from './ubicacion'

export function etiquetaReferencia(lugar: Lugar): string {
  return lugar.referencia_aproximada === true ? 'Ver ubicación en el mapa' : 'Ver oficina en el mapa'
}

// Las capas complementarias son de consulta. Nunca llegan al editor ni a MapDir.
export function conCartografiaComplementaria(datos: Datos, capas: Elemento[]): Datos {
  if (!capas.length) return datos
  const features = [...datos.features]
  const idsSede = new Map<number, number>()
  for (const f of capas.filter(f => f.properties.capa === 'sede')) {
    const p = f.properties
    const existente = features.find(e => e.properties.capa === 'sede' && e.properties.codigo === p.codigo)
    if (existente) { idsSede.set(p.id, existente.properties.id); continue }
    if (p.id >= 0 || !['Polygon', 'MultiPolygon'].includes(f.geometry.type) || features.some(e => e.properties.capa === 'sede' && e.properties.id === p.id)) continue
    features.push(f); idsSede.set(p.id, p.id)
  }
  for (const f of capas.filter(f => f.properties.capa === 'edificio')) {
    const p = f.properties, sedeId = idsSede.get(Number(p.sede_id))
    if (sedeId == null || p.id >= 0 || !['Polygon', 'MultiPolygon'].includes(f.geometry.type) || features.some(e => e.properties.capa === 'edificio' && (e.properties.codigo === p.codigo || e.properties.id === p.id))) continue
    features.push({ ...f, properties: { ...p, sede_id: sedeId } })
  }
  return preparar({ ...datos, features })
}

// Referencias documentales o simuladas; nunca oficinas GPS ni filas de MapDir.
export function referenciasDisponibles(datos: Datos, referencias: Elemento[]): Elemento[] {
  const catalogo = datos.leyenda.find(l => l.capa === 'ambiente' && l.tipo === 'OFICINA')
  const registradas = new Set(datos.features.filter(f => f.properties.capa === 'ambiente' && f.properties.tipo === 'OFICINA' && f.properties.grupo_id === 10).map(f => f.properties.unidad_id))
  const ids = new Set<number>()
  return referencias.flatMap(f => {
    const codigo = typeof f.properties.unidad_codigo === 'string' ? f.properties.unidad_codigo : f.properties.codigo.replace(/^REF-/, '')
    const u = datos.unidades.find(u => u.codigo === codigo && u.tipo === 'carrera')
    const edificio = datos.features.find(e => e.properties.capa === 'edificio' && (f.properties.edificio ? e.properties.codigo === f.properties.edificio : e.properties.id === f.properties.edificio_id))
    const adicional = f.properties.referencia_adicional_documentada === true
    if (!u || !edificio || f.geometry.type !== 'Point' || !dentroSede(f.geometry.coordinates as [number, number], edificio)) return []
    if (registradas.has(u.id) && (!adicional || datos.features.some(a => a.properties.capa === 'ambiente' && a.properties.tipo === 'OFICINA' && a.properties.grupo_id === 10 && a.properties.unidad_id === u.id && (a.properties.edificio_id === edificio.properties.id || a.geometry.type === 'Point' && dentroSede(a.geometry.coordinates as [number, number], edificio))))) return []
    const id = adicional ? f.properties.id : -u.id
    if (!Number.isSafeInteger(id) || id >= 0 || ids.has(id)) return []
    ids.add(id)
    const sede = datos.features.find(s => s.properties.capa === 'sede' && s.properties.id === edificio.properties.sede_id)
    const interiorSede = Boolean(sede && dentroSede(f.geometry.coordinates as [number, number], sede))
    return [{ ...f, properties: { ...f.properties, id, unidad_id: u.id, edificio_id: edificio.properties.id, sede_id: edificio.properties.sede_id, nombre: u.nombre, unidad_nombre: u.nombre, sede: edificio.properties.sede, sede_nombre: edificio.properties.sede_nombre, edificio: edificio.properties.codigo, edificio_nombre: edificio.properties.nombre, responsable: u.responsable, color: catalogo?.color ?? f.properties.color, categoria: catalogo?.categoria ?? f.properties.categoria, icono: catalogo?.icono ?? f.properties.icono, tipo_nombre: catalogo?.nombre ?? f.properties.tipo_nombre, interior_edificio_validado: true, interior_sede_validado: interiorSede, referencia_aproximada: true, verificado_en: null } }]
  })
}
