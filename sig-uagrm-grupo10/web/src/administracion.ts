import { clienteEditor } from './datos'
import type { Lugar } from './modelo'
import type { Datos, Elemento } from './modelo'
import { prepararOficina, type NuevaOficina } from './ubicacion'
import { esOficinaCarrera } from './directorio'

export async function crearOficina(datos: Datos, form: NuevaOficina) {
  const valores = prepararOficina(datos, form)
  if (!navigator.onLine) throw new Error('Se necesita conexión para registrar una oficina.')
  const client = clienteEditor()
  if (!(await client.auth.getSession()).data.session) throw new Error('Inicia sesión para guardar.')
  const { data, error } = await client.from('ambiente').insert({ ...valores, verificado_en: form.verificada ? hoyLocal() : null }).select('id,codigo').single()
  if (error) throw new Error(error.code === '23505' ? 'Ese código ya existe. Actualiza los datos y edita la oficina existente.' : error.message.slice(0, 600))
  return data
}

export async function actualizarOficina(datos: Datos, form: NuevaOficina, original: Elemento) {
  if (!esOficinaCarrera(datos, original) || original.properties.unidad_id !== form.unidadId) throw new Error('Selecciona una oficina de esta carrera y del Grupo 10.')
  const valores = prepararOficina(datos, form, original.properties.id)
  const mismoPunto = original.geometry.type === 'Point' && valores.geom === puntoEWKT(original.geometry.coordinates[0], original.geometry.coordinates[1])
  await guardarAtributos('ambiente', original.properties, { ...valores, tipo_ambiente_id: original.properties.tipo_ambiente_id,
    verificado_en: form.verificada ? hoyLocal() : mismoPunto ? original.properties.verificado_en || null : null })
  return { id: original.properties.id, codigo: original.properties.codigo }
}

export type TablaEditable = 'unidad' | 'ambiente'
export const camposUnidad = ['nombre', 'sigla', 'alias', 'tipo', 'padre_id', 'responsable', 'cargo_responsable', 'descripcion', 'servicios', 'correo', 'web'] as const
export const camposAmbiente = ['nombre', 'alias', 'tipo_ambiente_id', 'unidad_id', 'edificio_id', 'piso', 'referencia', 'encargado', 'telefono', 'horario', 'servicios', 'descripcion', 'verificado_en', 'geom', 'sede_id'] as const
export function atributosPermitidos(tabla: TablaEditable, valores: Record<string, unknown>) {
  const permitidos: readonly string[] = tabla === 'unidad' ? camposUnidad : camposAmbiente
  return Object.fromEntries(Object.entries(valores).filter(([k]) => permitidos.includes(k)))
}
export function hoyLocal(fecha = new Date()): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`
}
export function puntoEWKT(lon: number, lat: number): string {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) throw new Error('Coordenadas inválidas.')
  return `SRID=4326;POINT(${lon} ${lat})`
}
export async function guardarAtributos(tabla: TablaEditable, original: Lugar, valores: Record<string, unknown>) {
  if (original.grupo_id !== 10) throw new Error('Solo se pueden editar elementos del Grupo 10.')
  if (!original.actualizado_en) throw new Error('Vuelva a cargar el registro antes de editarlo.')
  if (!navigator.onLine) throw new Error('Se necesita conexión para guardar. No se encolan cambios sin red.')
  const client = clienteEditor()
  if (!(await client.auth.getSession()).data.session) throw new Error('Inicie sesión para guardar.')
  const { data, error } = await client.from(tabla).update(atributosPermitidos(tabla, valores)).eq('id', original.id).eq('grupo_id', 10).eq('actualizado_en', original.actualizado_en).select('id')
  if (error) throw new Error(error.message.slice(0, 600))
  if (!data?.length) throw new Error('El registro cambió o la sesión no tiene permiso. Recargue antes de guardar nuevamente.')
}
export const vistasCalidad = ['v_ambiente_fuera_de_edificio', 'v_via_desconectada', 'v_entrada_sin_via'] as const
export async function leerCalidad() {
  const client = clienteEditor()
  return Promise.all(vistasCalidad.map(async vista => {
    const { data, error, count } = await client.from(vista).select('id,codigo', { count: 'exact' }).order('id').limit(100)
    if (error) throw new Error(`No se pudo leer ${vista}: ${error.message.slice(0, 300)}`)
    return { vista, filas: data || [], total: count || 0 }
  }))
}
export function validarFoto(file: Pick<File, 'size' | 'type'>): string {
  const extensiones: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
  if (!extensiones[file.type]) throw new Error('Solo se aceptan imágenes JPEG, PNG o WebP.')
  if (file.size <= 0 || file.size > 10 * 1024 * 1024) throw new Error('La foto debe pesar entre 1 byte y 10 MB.')
  return extensiones[file.type]
}
export async function subirFoto(elemento: Lugar, archivo: File, tipo: string, principal: boolean, descripcion: string) {
  const extension = validarFoto(archivo)
  if (elemento.grupo_id !== 10 || !['ambiente', 'edificio', 'area', 'punto_interes'].includes(elemento.capa)) throw new Error('Seleccione un elemento físico del Grupo 10. Una unidad no tiene fotos propias en el modelo.')
  if (!['fachada', 'puerta', 'interior', 'referencia'].includes(tipo)) throw new Error('Tipo de foto inválido.')
  if (!navigator.onLine) throw new Error('Se necesita conexión para subir fotos.')
  const client = clienteEditor()
  if (!(await client.auth.getSession()).data.session) throw new Error('Inicie sesión para subir fotos.')
  const { data: grupo, error: eGrupo } = await client.from('grupo').select('codigo').eq('id', 10).single()
  if (eGrupo || !grupo || !/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(grupo.codigo)) throw new Error('No se pudo leer el código del Grupo 10.')
  const ruta = `${grupo.codigo}/${elemento.codigo}/${crypto.randomUUID()}.${extension}`
  const { error: eArchivo } = await client.storage.from('fotos').upload(ruta, archivo, { contentType: archivo.type, upsert: false })
  if (eArchivo) throw new Error(`No se subió la foto: ${eArchivo.message.slice(0, 300)}`)
  const { error: eFoto } = await client.from('foto').insert({ [`${elemento.capa}_id`]: elemento.id, ruta, tipo, principal, descripcion: descripcion.trim() || null, grupo_id: 10 })
  if (eFoto) {
    const { error: limpieza } = await client.storage.from('fotos').remove([ruta])
    throw new Error(`${eFoto.code === '23505' ? 'Ya existe una foto principal o un registro duplicado. Quite la opción principal e intente otra vez.' : eFoto.message.slice(0, 300)}${limpieza ? ` No se pudo retirar el archivo sin ficha: ${ruta}. Retírelo desde Storage.` : ' Se retiró el archivo subido para evitar una foto sin ficha.'}`)
  }
  return ruta
}
