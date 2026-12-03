import type { Datos, Elemento, Lugar } from './modelo'
import { dentroSede } from './ubicacion'

export function etiquetaReferencia(lugar: Lugar): string {
  return lugar.dato_simulado === true ? 'Ver ubicación simulada' : 'Ver módulo aproximado'
}

// Referencias documentales o simuladas; nunca oficinas GPS ni filas de MapDir.
export function referenciasDisponibles(datos: Datos, referencias: Elemento[]): Elemento[] {
  const registradas = new Set(datos.features.filter(f => f.properties.capa === 'ambiente' && f.properties.tipo === 'OFICINA' && f.properties.grupo_id === 10).map(f => f.properties.unidad_id))
  return referencias.flatMap(f => {
    const codigo = typeof f.properties.unidad_codigo === 'string' ? f.properties.unidad_codigo : f.properties.codigo.replace(/^REF-/, '')
    const u = datos.unidades.find(u => u.codigo === codigo && u.tipo === 'carrera')
    const edificio = datos.features.find(e => e.properties.capa === 'edificio' && (f.properties.edificio ? e.properties.codigo === f.properties.edificio : e.properties.id === f.properties.edificio_id))
    if (!u || registradas.has(u.id) || !edificio || f.geometry.type !== 'Point' || !dentroSede(f.geometry.coordinates as [number, number], edificio)) return []
    return [{ ...f, properties: { ...f.properties, id: -u.id, unidad_id: u.id, edificio_id: edificio.properties.id, sede_id: edificio.properties.sede_id, nombre: u.nombre, unidad_nombre: u.nombre, sede: edificio.properties.sede, edificio: edificio.properties.codigo, edificio_nombre: edificio.properties.nombre, responsable: u.responsable, referencia_aproximada: true, verificado_en: null } }]
  })
}
