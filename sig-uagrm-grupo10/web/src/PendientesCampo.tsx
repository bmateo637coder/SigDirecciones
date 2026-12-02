import { useState } from 'react'
import { useCampo } from './contextoCampo'
import { quitarPendiente, reintentarPendiente, type PendienteCampo } from './colaCampo'
import { useProteccionEdicion } from './edicion'

export default function PendientesCampo({ editar }: { editar: (p: PendienteCampo) => void }) {
  const campo = useCampo(), proteccion = useProteccionEdicion()
  const [error, setError] = useState('')
  const bloqueado = proteccion.ocupado || campo.sincronizando
  const ejecutar = async (accion: () => Promise<void>) => {
    try { setError(''); await accion(); await campo.refrescar() } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la operación.') }
  }
  const exportar = () => {
    const blob = new Blob([JSON.stringify({ formato: 'uagrm-campo-v1', exportado: new Date().toISOString(), pendientes: campo.pendientes }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob), a = document.createElement('a')
    a.href = url; a.download = `oficinas-pendientes-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  if (!campo.disponible && !campo.pendientes.length) return null
  return <section className="pendientes-campo" aria-label="Ubicaciones pendientes de sincronizar">
    <div className="cabecera-pendientes"><h2>{campo.pendientes.length} ubicaciones pendientes</h2><button type="button" disabled={bloqueado || proteccion.sucio || !campo.online || !campo.pendientes.length} onClick={() => void campo.sincronizar()}>{campo.sincronizando ? 'Sincronizando…' : 'Sincronizar ahora'}</button></div>
    {campo.pendientes.length > 0 && <details open={campo.pendientes.some(p => p.estado !== 'pendiente')}><summary>Revisar capturas pendientes ({campo.pendientes.length})</summary>
    <p>Guardadas únicamente en este teléfono hasta que el envío se confirme. No borres los datos del navegador. Usa siempre la misma cuenta, navegador y dirección web.</p>
    <button type="button" onClick={exportar}>Descargar respaldo de mis capturas</button>
    {campo.pendientes.map(p => <article className="pendiente-campo" key={p.id}>
      <strong>{p.form.nombre}</strong><span>{p.estado === 'pendiente' ? 'Pendiente de envío' : p.estado === 'conflicto' ? 'Conflicto · requiere revisión' : 'No enviado · revisa los datos'}</span>
      <p>Latitud {p.form.latitud} · Longitud {p.form.longitud}<br />Capturada: {new Date(p.creado).toLocaleString('es-BO')}</p>
      {p.detalle && <p role="alert">{p.detalle}</p>}
      {p.estado === 'conflicto' && <p>Conserva un respaldo. Recarga los datos compartidos y compara la oficina antes de descartar este pendiente y registrar una corrección sobre la versión actual.</p>}
      <div className="acciones-pendiente">
        {p.estado !== 'conflicto' && <button type="button" disabled={bloqueado} onClick={() => { if (proteccion.puedeSalir()) editar(p) }}>Corregir captura</button>}
        {p.estado === 'error' && <button type="button" disabled={bloqueado} onClick={() => void ejecutar(() => reintentarPendiente(p))}>Reintentar envío</button>}
        <button type="button" disabled={bloqueado} onClick={() => { if (window.confirm(`¿Descartar la captura local de ${p.form.nombre}? Esta acción no elimina oficinas compartidas. Descarga un respaldo si necesitas conservarla.`)) void ejecutar(() => quitarPendiente(p, campo.acceso!.id)) }}>Descartar pendiente</button>
      </div>
    </article>)}</details>}
    {!campo.pendientes.length && <p>Todo sincronizado. Las nuevas capturas aparecerán aquí.</p>}
    {(campo.mensaje || campo.error || error) && <p role={campo.error || error ? 'alert' : 'status'}>{error || campo.error || campo.mensaje}</p>}
  </section>
}
