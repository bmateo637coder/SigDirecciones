import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { clienteEditor, remoto } from './datos'
import { listarPendientes, sincronizarPendientes, type PendienteCampo } from './colaCampo'
import { eventoCampo, leerAcceso, type AccesoCampo } from './sesionCampo'
import { ContextoCampo } from './contextoCampo'
import { useProteccionEdicion, useProteccionFormulario } from './edicion'
import type { Datos } from './modelo'

export default function CampoOffline({ children, onDatos }: { children: ReactNode; onDatos: (datos: Datos) => void }) {
  const [habilitado, setHabilitado] = useState(leerAcceso)
  const [local, setLocal] = useState<AccesoCampo | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [online, setOnline] = useState(navigator.onLine)
  const [pendientes, setPendientes] = useState<PendienteCampo[]>([])
  const [sincronizando, setSincronizando] = useState(false), [mensaje, setMensaje] = useState(''), [error, setError] = useState('')
  const ejecutando = useRef(false)
  const ultimaAuto = useRef(0), usuarioAuto = useRef('')
  const lectura = useRef(0)
  const proteccion = useProteccionEdicion()
  useProteccionFormulario(false, sincronizando)
  const usuario = session?.user.id || local?.id || ''
  const acceso = session ? { id: session.user.id, email: session.user.email || '' } : local
  const refrescar = useCallback(async () => {
    const turno = ++lectura.current
    setHabilitado(leerAcceso())
    if (!usuario) { setPendientes([]); return }
    try { const lista = await listarPendientes(usuario); if (turno === lectura.current) { setPendientes(lista); setError('') } }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo leer el almacenamiento local.') }
  }, [usuario])
  useEffect(() => {
    const red = () => {
      setOnline(navigator.onLine)
      if (navigator.onLine) ultimaAuto.current = 0
      if (remoto) void (navigator.onLine ? clienteEditor().auth.startAutoRefresh() : clienteEditor().auth.stopAutoRefresh()).catch(() => {})
    }
    window.addEventListener('online', red); window.addEventListener('offline', red)
    const { data } = remoto ? clienteEditor().auth.onAuthStateChange((_event, s) => { setSession(s); if (_event === 'SIGNED_OUT') setLocal(null) }) : { data: null }
    if (remoto && !navigator.onLine) void clienteEditor().auth.stopAutoRefresh().catch(() => {})
    return () => { window.removeEventListener('online', red); window.removeEventListener('offline', red); data?.subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    const cambio = () => { void refrescar() }
    const inicio = setTimeout(cambio, 0)
    window.addEventListener(eventoCampo, cambio); window.addEventListener('storage', cambio); window.addEventListener('focus', cambio)
    return () => { clearTimeout(inicio); window.removeEventListener(eventoCampo, cambio); window.removeEventListener('storage', cambio); window.removeEventListener('focus', cambio) }
  }, [refrescar])
  const sincronizar = useCallback(async () => {
    if (!usuario || ejecutando.current || proteccion.sucio || proteccion.ocupado) return
    ejecutando.current = true; setSincronizando(true); setMensaje('Sincronizando ubicaciones…'); setError('')
    try {
      const resultado = await sincronizarPendientes(usuario)
      if (resultado.datos) onDatos(resultado.datos)
      setMensaje(resultado.mensaje)
    } catch (e) { setMensaje(e instanceof Error ? e.message : 'No se pudo sincronizar. Los pendientes se conservan.') }
    finally { ejecutando.current = false; setSincronizando(false); await refrescar() }
  }, [usuario, proteccion.sucio, proteccion.ocupado, onDatos, refrescar])
  // Mantener abierta la app: online/foco/intervalo. No se promete envío con el navegador cerrado.
  const accion = useRef(sincronizar)
  useEffect(() => { accion.current = sincronizar }, [sincronizar])
  const hayPendientes = pendientes.some(p => p.estado === 'pendiente')
  const listoParaEnviar = online && Boolean(session) && hayPendientes && !proteccion.sucio && !proteccion.ocupado
  const idSesion = session?.user.id || ''
  useEffect(() => {
    if (!listoParaEnviar) return
    const intentar = () => {
      if (usuarioAuto.current !== idSesion) { usuarioAuto.current = idSesion; ultimaAuto.current = 0 }
      if (document.visibilityState !== 'visible' || Date.now() - ultimaAuto.current < 30000) return
      ultimaAuto.current = Date.now()
      void accion.current()
    }
    const pronto = setTimeout(intentar, 1000), intervalo = setInterval(intentar, 30000)
    window.addEventListener('focus', intentar); document.addEventListener('visibilitychange', intentar)
    return () => { clearTimeout(pronto); clearInterval(intervalo); window.removeEventListener('focus', intentar); document.removeEventListener('visibilitychange', intentar) }
  }, [listoParaEnviar, idSesion])
  return <ContextoCampo.Provider value={{ acceso, habilitado, disponible: Boolean(acceso && habilitado?.id === acceso.id), online, pendientes: pendientes.filter(p => p.usuario === usuario), sincronizando, mensaje, error,
    continuar: () => { setLocal(leerAcceso()); setMensaje('Acceso local abierto. La cuenta se comprobará al sincronizar con internet.') }, bloquear: () => { setLocal(null) }, refrescar, sincronizar }}>{children}</ContextoCampo.Provider>
}
