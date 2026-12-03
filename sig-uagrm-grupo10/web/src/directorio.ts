import { normalizar, texto, type Datos, type Elemento, type Lugar } from './modelo'

export interface Ubicacion { unidad: string; ubicacion: string; pendiente: boolean }
export interface Carrera { unidad: Lugar; facultad?: Lugar; referencia?: Ubicacion; ambientes: Elemento[] }
export interface FiltroOficinas { texto: string; facultad: string; verificacion: string; edificio?: string; contacto?: string; pisoMin?: string; pisoMax?: string }
export const filtroInicial: FiltroOficinas = { texto: '', facultad: '', verificacion: '', edificio: '', contacto: '', pisoMin: '', pisoMax: '' }

export function esOficinaCarrera(datos: Datos, f: Elemento): boolean {
  const p = f.properties
  if (p.capa !== 'ambiente' || p.grupo_id !== 10 || p.referencia_aproximada === true || f.geometry.type !== 'Point') return false
  const tipo = p.tipo ?? datos.tipos.find(t => t.capa === 'ambiente' && t.id === p.tipo_ambiente_id)?.codigo
  return tipo === 'OFICINA' && datos.unidades.some(u => u.tipo === 'carrera' && u.id === p.unidad_id)
}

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
    ambientes: datos.features.filter(f => f.properties.unidad_id === unidad.id && esOficinaCarrera(datos, f) && sedes.has(f.properties.sede || '')),
  })).sort((a, b) => texto(a.unidad.nombre).localeCompare(texto(b.unidad.nombre), 'es') || a.unidad.codigo.localeCompare(b.unidad.codigo))
}

export interface FiltrosCarreras { sede?: string; ubicacion?: string; contacto?: string; edificio?: string; pisoMin?: string; pisoMax?: string }
export function ambientesVisibles(carrera: Carrera, filtros: FiltrosCarreras = {}): Elemento[] {
  return carrera.ambientes.filter(a => (!filtros.sede || a.properties.sede === filtros.sede) &&
    (filtros.ubicacion !== 'verificada' || Boolean(a.properties.verificado_en)) &&
    (filtros.ubicacion !== 'pendiente' || !a.properties.verificado_en) &&
    (!filtros.edificio || String(a.properties.edificio_id) === filtros.edificio) &&
    (!filtros.pisoMin?.trim() || a.properties.piso != null && Number(a.properties.piso) >= Number(filtros.pisoMin)) &&
    (!filtros.pisoMax?.trim() || a.properties.piso != null && Number(a.properties.piso) <= Number(filtros.pisoMax)) &&
    (filtros.contacto !== 'telefono' || Boolean(texto(a.properties.telefono).trim())))
}
function coincideTexto(carrera: Carrera, query: string, ambientes: Elemento[]): boolean {
  const c = carrera
  const buscable = normalizar([c.unidad.nombre, c.unidad.codigo, c.unidad.sigla, c.unidad.responsable, c.unidad.cargo_responsable,
    c.unidad.correo, c.unidad.descripcion, c.unidad.alias, c.unidad.servicios, c.facultad?.codigo, c.facultad?.nombre, c.referencia?.ubicacion,
    ...ambientes.flatMap(a => [a.properties.nombre, a.properties.codigo, a.properties.referencia, a.properties.telefono, a.properties.horario])].filter(Boolean).join(' '))
  return normalizar(query.trim()).split(/\s+/).every(palabra => buscable.includes(palabra))
}
export function filtrarCarreras(carreras: Carrera[], query: string, facultad: string, filtros: FiltrosCarreras = {}): Carrera[] {
  return carreras.filter(c => {
    const ambientes = ambientesVisibles(c, filtros)
    return (!facultad || c.facultad?.codigo === facultad) && (!filtros.sede || ambientes.length > 0) &&
      (!filtros.ubicacion || (filtros.ubicacion === 'con' ? ambientes.length > 0 : filtros.ubicacion === 'sin' ? c.ambientes.length === 0 : filtros.ubicacion === 'verificada' ? ambientes.some(a => Boolean(a.properties.verificado_en)) : false)) &&
      (!filtros.contacto || (filtros.contacto === 'correo' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto(c.unidad.correo)))) &&
      coincideTexto(c, query, ambientes)
  })
}

export function filtrarOficinas(carreras: Carrera[], query: string, facultad: string, filtros: FiltrosCarreras = {}): Elemento[] {
  return carreras.filter(c => !facultad || c.facultad?.codigo === facultad)
    .flatMap(c => ambientesVisibles(c, filtros).filter(a => coincideTexto(c, query, [a])))
}
