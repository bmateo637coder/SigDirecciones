import { useCallback, useEffect, useRef, useState } from 'react'
import { cargarDatos, usaRemoto } from './datos'
import type { Datos } from './modelo'
import { reconciliarDatos } from './sincronizacion'

export function useSincronizacion(datos: Datos, onDatos: (d: Datos) => void, pausada: boolean) {
  const [estado, setEstado] = useState({ ocupado: false, error: '', consultado: datos.meta.generado_en })
  const actual = useRef(datos), pendiente = useRef<AbortController | null>(null)
  const reanudar = useRef(false), activo = usaRemoto(datos) && !pausada
  useEffect(() => { actual.current = datos }, [datos])
  const actualizar = useCallback(async () => {
    if (!activo || pendiente.current || !navigator.onLine || document.visibilityState === 'hidden') return
    const controller = new AbortController()
    pendiente.current = controller
    setEstado(e => ({ ...e, ocupado: true, error: '' }))
    // El plazo cubre también un transporte que no responda a abortSignal.
    const limite = setTimeout(() => {
      controller.abort(); pendiente.current = null
      setEstado(e => ({ ...e, ocupado: false, error: 'No se pudieron actualizar los datos. Se conserva la última consulta; volveremos a intentarlo.' }))
    }, 20000)
    controller.signal.addEventListener('abort', () => { clearTimeout(limite); setEstado(e => ({ ...e, ocupado: false })) }, { once: true })
    try {
      const nuevos = await cargarDatos(controller.signal)
      if (controller.signal.aborted) return
      const combinados = reconciliarDatos(actual.current, nuevos)
      actual.current = combinados
      onDatos(combinados)
      setEstado({ ocupado: false, error: '', consultado: new Date().toISOString() })
    } catch {
      if (!controller.signal.aborted) setEstado(e => ({ ...e, ocupado: false, error: 'No se pudieron actualizar los datos. Se conserva la última consulta; volveremos a intentarlo.' }))
    } finally {
      clearTimeout(limite)
      if (pendiente.current === controller) pendiente.current = null
    }
  }, [activo, onDatos])
  useEffect(() => {
    if (!activo) { reanudar.current = pausada; return }
    const timer = setInterval(() => void actualizar(), 30000)
    const volver = () => { void actualizar() }
    window.addEventListener('focus', volver)
    window.addEventListener('online', volver)
    document.addEventListener('visibilitychange', volver)
    if (reanudar.current) { reanudar.current = false; void actualizar() }
    return () => {
      clearInterval(timer); pendiente.current?.abort(); pendiente.current = null
      window.removeEventListener('focus', volver); window.removeEventListener('online', volver)
      document.removeEventListener('visibilitychange', volver)
    }
  }, [activo, pausada, actualizar])
  return { ...estado, activo, actualizar }
}
