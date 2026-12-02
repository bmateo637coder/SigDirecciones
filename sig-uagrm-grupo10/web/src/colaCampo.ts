import type { Datos, Elemento } from './modelo'
import { prepararOficina, type NuevaOficina } from './ubicacion'
import { cargarDatos, clienteEditor } from './datos'
import { hoyLocal, puntoEWKT } from './administracion'
import { avisarCampo } from './sesionCampo'
import { esOficinaCarrera } from './directorio'

const proyecto = import.meta.env.VITE_SUPABASE_URL || 'local'
const nombreDB = 'uagrm-oficinas-campo-v1'
const claveBloqueo = `uagrm-envio:${proyecto}`
export interface PendienteCampo {
  id: string; proyecto: string; usuario: string; creado: string; form: NuevaOficina
  original: Elemento | null; verificadoEn: string | null
  estado: 'pendiente' | 'conflicto' | 'error'; detalle: string
}
function abrirDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('Este navegador no permite guardar sin conexión.')); return }
    const peticion = indexedDB.open(nombreDB, 1)
    peticion.onupgradeneeded = () => { peticion.result.createObjectStore('oficinas', { keyPath: 'id' }) }
    peticion.onsuccess = () => resolve(peticion.result)
    peticion.onerror = () => reject(new Error('No se pudo abrir el almacenamiento del teléfono. No se ha guardado la ubicación.'))
    peticion.onblocked = () => reject(new Error('Cierra las otras pestañas del mapa para preparar el almacenamiento.'))
  })
}
// Se confirma solo al completar la transacción, nunca al completar una petición aislada.
async function transaccion<T>(modo: IDBTransactionMode, operar: (store: IDBObjectStore, resultado: (valor: T) => void) => void): Promise<T> {
  const db = await abrirDB()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('oficinas', modo); let valor: T
    tx.oncomplete = () => { db.close(); resolve(valor); if (modo === 'readwrite') avisarCampo() }
    tx.onabort = tx.onerror = () => { db.close(); reject(new Error('No se pudo guardar en este teléfono. Libera espacio y vuelve a intentar; conserva el formulario.')) }
    try { operar(tx.objectStore('oficinas'), v => { valor = v }) } catch (e) { tx.abort(); reject(e) }
  })
}
export function listarPendientes(usuario: string): Promise<PendienteCampo[]> {
  return transaccion('readonly', (store, resultado) => {
    store.getAll().onsuccess = e => resultado((e.target as IDBRequest<PendienteCampo[]>).result.filter(p => p.proyecto === proyecto && p.usuario === usuario).sort((a, b) => a.creado.localeCompare(b.creado)))
  })
}
async function sinEnvioSimultaneo<T>(accion: () => Promise<T>): Promise<T> {
  if (!navigator.locks) return accion() // Capturar sigue siendo posible; enviar exige Web Locks.
  return navigator.locks.request(claveBloqueo, { ifAvailable: true }, lock => {
    if (!lock) throw new Error('Otra pestaña está enviando capturas. Espera antes de corregir o descartar un pendiente.')
    return accion()
  })
}
export async function guardarPendiente(datos: Datos, usuario: string, form: NuevaOficina, original: Elemento | null, existente?: PendienteCampo): Promise<PendienteCampo> {
  return sinEnvioSimultaneo(() => guardarCaptura(datos, usuario, form, original, existente))
}
async function guardarCaptura(datos: Datos, usuario: string, form: NuevaOficina, original: Elemento | null, existente?: PendienteCampo): Promise<PendienteCampo> {
  if (!usuario) throw new Error('Habilita este equipo con tu cuenta antes de guardar sin conexión.')
  if (existente && (existente.usuario !== usuario || existente.proyecto !== proyecto)) throw new Error('Este pendiente pertenece a otra cuenta.')
  if (existente?.estado === 'conflicto') throw new Error('Revisa primero la versión compartida antes de resolver este conflicto.')
  const previos = await listarPendientes(usuario)
  if (existente && !previos.some(p => p.id === existente.id)) throw new Error('Esta captura ya se sincronizó o fue descartada. Recarga los datos antes de editarla.')
  if (previos.some(p => p.id !== existente?.id && (original ? p.original?.properties.id === original.properties.id : !p.original && p.form.unidadId === form.unidadId))) throw new Error('Ya hay una captura pendiente para esta oficina. Abre Corregir captura antes de guardar otra.')
  if (original && (!esOficinaCarrera(datos, original) || !original.properties.actualizado_en || original.properties.unidad_id !== form.unidadId)) throw new Error('Recarga la oficina antes de editarla.')
  const id = existente?.id || crypto.randomUUID()
  // El código estable evita duplicar una inserción si se perdió su confirmación HTTP.
  const formulario = { ...form, codigo: existente?.form.codigo || (original ? form.codigo : `${form.codigo}-${id.replaceAll('-', '').toUpperCase()}`) }
  prepararOficina(datos, formulario, original?.properties.id)
  const mismoPunto = original?.geometry.type === 'Point' && puntoEWKT(...original.geometry.coordinates.slice(0, 2) as [number, number]) === prepararOficina(datos, formulario, original.properties.id).geom
  const mismoPendiente = existente && existente.form.latitud === formulario.latitud && existente.form.longitud === formulario.longitud
  const pendiente: PendienteCampo = { id, proyecto, usuario, creado: existente?.creado || new Date().toISOString(), form: formulario, original,
    verificadoEn: formulario.verificada ? hoyLocal() : mismoPendiente ? existente.verificadoEn : mismoPunto ? String(original?.properties.verificado_en || '') || null : null, estado: 'pendiente', detalle: '' }
  await transaccion<void>('readwrite', (store, resultado) => {
    store.getAll().onsuccess = e => {
      const duplicado = (e.target as IDBRequest<PendienteCampo[]>).result.some(p => p.proyecto === proyecto && p.usuario === usuario && p.id !== id && (original ? p.original?.properties.id === original.properties.id : !p.original && p.form.unidadId === form.unidadId))
      if (duplicado) { store.transaction.abort(); return }
      try { store.put(pendiente); resultado(undefined) } catch { store.transaction.abort() }
    }
  })
  return pendiente
}
async function actualizarPendiente(p: PendienteCampo) { return transaccion<void>('readwrite', (store, r) => { store.put(p); r(undefined) }) }
export async function quitarPendiente(p: PendienteCampo, usuario: string) {
  return sinEnvioSimultaneo(() => eliminarCaptura(p, usuario))
}
async function eliminarCaptura(p: PendienteCampo, usuario: string) {
  if (p.usuario !== usuario || p.proyecto !== proyecto) throw new Error('El pendiente pertenece a otra cuenta.')
  await transaccion<void>('readwrite', (store, r) => { store.delete(p.id); r(undefined) })
}
export function coincidePendiente(p: PendienteCampo, actual: Elemento, valores: Record<string, unknown>): boolean {
  if (actual.geometry.type !== 'Point' || actual.properties.grupo_id !== 10) return false
  const geom = puntoEWKT(...actual.geometry.coordinates.slice(0, 2) as [number, number])
  return Object.entries(valores).every(([k, v]) => k === 'geom' ? v === geom : (actual.properties[k] ?? null) === v) && actual.properties.codigo === p.form.codigo
}
export class ConflictoCampo extends Error {}
export async function enviarPendiente(p: PendienteCampo, datos: Datos) {
  const client = clienteEditor()
  const actual = datos.features.find(f => f.properties.capa === 'ambiente' && (p.original ? f.properties.id === p.original.properties.id : f.properties.codigo === p.form.codigo))
  // La revisión geográfica y de catálogos usa una lectura nueva, no la copia de campo.
  const valores = { ...prepararOficina(datos, p.form, actual?.properties.id), verificado_en: p.verificadoEn }
  if (actual && coincidePendiente(p, actual, valores)) return // Confirmación perdida: ya está aplicado.
  if (p.original && (!actual || actual.properties.actualizado_en !== p.original.properties.actualizado_en)) throw new ConflictoCampo('Otra persona modificó o eliminó esta oficina. Revisa la versión compartida; no se sobrescribió.')
  if (!p.original && actual) throw new ConflictoCampo('El código ya existe con otros datos. Revisa la oficina compartida.')
  if (p.original) {
    const { codigo: _codigo, ...cambios } = valores
    void _codigo
    const { data, error } = await client.from('ambiente').update(cambios).eq('id', p.original.properties.id).eq('grupo_id', 10).eq('actualizado_en', p.original.properties.actualizado_en).select('id')
    if (error) throw new Error(error.message.slice(0, 500))
    if (!data?.length) throw new ConflictoCampo('La oficina cambió durante el envío o tu cuenta no tiene permiso. Revisa la versión compartida.')
  } else {
    const { error } = await client.from('ambiente').insert(valores).select('id,codigo').single()
    if (error) throw new Error(error.message.slice(0, 500))
  }
}
export async function sincronizarPendientes(usuario: string): Promise<{ datos: Datos | null; enviados: number; mensaje: string }> {
  if (!navigator.onLine) return { datos: null, enviados: 0, mensaje: 'Sin conexión. Las ubicaciones siguen guardadas en este equipo.' }
  if (!navigator.locks) throw new Error('La sincronización necesita un navegador actualizado con HTTPS. Los pendientes se conservan.')
  return navigator.locks.request(claveBloqueo, { ifAvailable: true }, async lock => {
    if (!lock) return { datos: null, enviados: 0, mensaje: 'Otra pestaña está sincronizando. Espera un momento.' }
    let pendientes = await listarPendientes(usuario)
    if (!pendientes.some(p => p.estado === 'pendiente')) return { datos: null, enviados: 0, mensaje: '' }
    const client = clienteEditor()
    const { data, error } = await client.auth.getUser()
    if (error || data.user?.id !== usuario) throw new Error('Inicia sesión con la misma cuenta para sincronizar. Tus pendientes se conservan.')
    const nuevos = await cargarDatos(AbortSignal.timeout(20000)); let enviados = 0
    pendientes = await listarPendientes(usuario)
    for (const p of pendientes.filter(p => p.estado === 'pendiente')) {
      // Una salida o cambio de cuenta nunca permite enviar como el siguiente usuario.
      const session = (await client.auth.getSession()).data.session
      if (!navigator.onLine || session?.user.id !== usuario) break
      try {
        await enviarPendiente(p, nuevos)
        await eliminarCaptura(p, usuario); enviados++
      } catch (e) {
        const detalle = e instanceof Error ? e.message : 'No se pudo enviar la ubicación.'
        // Un fallo de red/confirmación mantiene la misma operación reintentable.
        if (!navigator.onLine || /fetch|network|abort|timeout|conexión/i.test(detalle)) break
        await actualizarPendiente({ ...p, estado: e instanceof ConflictoCampo ? 'conflicto' : 'error', detalle })
      }
    }
    // Solo dos lecturas completas por lote, en lugar de descargar todas las capas
    // por cada oficina. El PATCH conserva el control de versión en el servidor.
    // Un refresco fallido después de confirmar no vuelve a crear el pendiente.
    let actualizados = nuevos
    if (enviados) {
      try { actualizados = await cargarDatos(AbortSignal.timeout(20000)) }
      catch { return { datos: null, enviados, mensaje: `${enviados} ubicación(es) enviada(s). No se pudo refrescar el mapa; recarga con conexión. Los demás pendientes se conservan.` } }
    }
    return { datos: actualizados, enviados, mensaje: enviados ? `${enviados} ubicación(es) sincronizada(s). El mapa compartido está actualizado.` : 'Los pendientes siguen en este equipo. Revisa su estado o vuelve a intentar.' }
  })
}
export async function reintentarPendiente(p: PendienteCampo) {
  if (p.estado === 'conflicto') throw new Error('Para un conflicto, consulta la versión actual y vuelve a registrar el cambio sobre ella.')
  await sinEnvioSimultaneo(() => actualizarPendiente({ ...p, estado: 'pendiente', detalle: '' }))
}
