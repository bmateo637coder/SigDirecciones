import { normalizar, texto, type Datos, type Elemento, type Lugar } from './modelo'

export interface Ubicacion { unidad: string; ubicacion: string; pendiente: boolean }
export interface Carrera { unidad: Lugar; facultad?: Lugar; referencia?: Ubicacion; ambientes: Elemento[] }

export async function cargarReferencias(signal?: AbortSignal): Promise<Ubicacion[]> {
  const response = await fetch(`${import.meta.env.BASE_URL}datos/ubicaciones.json`, { signal })
  if (!response.ok) throw new Error('No se pudieron cargar las referencias textuales del directorio.')
  const data = await response.json() as { ubicaciones: Ubicacion[] }
  if (!Array.isArray(data.ubicaciones) || !data.ubicaciones.every(r => typeof r.unidad === 'string' && typeof r.ubicacion === 'string' && typeof r.pendiente === 'boolean')) {
    throw new Error('Las referencias del directorio tienen un formato inesperado.')
  }
  return data.ubicaciones
}

export function carrerasDirectorio(datos: Datos, referencias: Ubicacion[]): Carrera[] {
  const facultades = new Map(datos.unidades.filter(u => u.tipo === 'facultad').map(u => [u.id, u]))
  const refs = new Map(referencias.map(r => [r.unidad, r]))
  const sedes = new Set(datos.features.filter(f => f.properties.capa === 'sede').map(f => f.properties.codigo))
  return datos.unidades.filter(u => u.tipo === 'carrera').map(unidad => ({
    unidad, facultad: facultades.get(Number(unidad.padre_id)), referencia: refs.get(unidad.codigo),
    ambientes: datos.features.filter(f => f.properties.capa === 'ambiente' && f.properties.unidad_id === unidad.id &&
      f.geometry.type === 'Point' && sedes.has(f.properties.sede || '')),
  })).sort((a, b) => texto(a.unidad.nombre).localeCompare(texto(b.unidad.nombre), 'es') || a.unidad.codigo.localeCompare(b.unidad.codigo))
}

export interface FiltrosCarreras { sede?: string; ubicacion?: string; contacto?: string }
export function filtrarCarreras(carreras: Carrera[], query: string, facultad: string, filtros: FiltrosCarreras = {}): Carrera[] {
  const q = normalizar(query.trim())
  return carreras.filter(c => {
    const ambientes = c.ambientes.filter(a => !filtros.sede || a.properties.sede === filtros.sede)
    return (!facultad || c.facultad?.codigo === facultad) && (!filtros.sede || ambientes.length > 0) &&
      (!filtros.ubicacion || (filtros.ubicacion === 'con' ? ambientes.length > 0 : filtros.ubicacion === 'sin' ? c.ambientes.length === 0 : filtros.ubicacion === 'verificada' ? ambientes.some(a => Boolean(a.properties.verificado_en)) : false)) &&
      (!filtros.contacto || (filtros.contacto === 'correo' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto(c.unidad.correo)))) &&
      (!q || normalizar([c.unidad.nombre, c.unidad.codigo, c.unidad.sigla, c.unidad.responsable, c.unidad.correo, c.unidad.descripcion, c.referencia?.ubicacion,
        ...ambientes.flatMap(a => [a.properties.nombre, a.properties.codigo, a.properties.referencia, a.properties.telefono, a.properties.horario])].filter(Boolean).join(' ')).includes(q))
  })
}
