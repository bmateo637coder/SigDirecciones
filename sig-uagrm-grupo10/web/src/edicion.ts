import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'

interface EstadoEdicion { sucio: boolean; ocupado: boolean }
interface ProteccionEdicion extends EstadoEdicion { reportar: (id: string, estado: EstadoEdicion | null) => void; puedeSalir: () => boolean }
export const ContextoEdicion = createContext<ProteccionEdicion | null>(null)

export function useControlEdicion(): ProteccionEdicion {
  const formularios = useRef(new Map<string, EstadoEdicion>())
  const [resumen, setResumen] = useState<EstadoEdicion>({ sucio: false, ocupado: false })
  const reportar = useCallback((id: string, estado: EstadoEdicion | null) => {
    if (estado) formularios.current.set(id, estado); else formularios.current.delete(id)
    const estados = [...formularios.current.values()]
    const sucio = estados.some(e => e.sucio), ocupado = estados.some(e => e.ocupado)
    setResumen(anterior => anterior.sucio === sucio && anterior.ocupado === ocupado ? anterior : { sucio, ocupado })
  }, [])
  const puedeSalir = useCallback(() => {
    const estados = [...formularios.current.values()]
    if (estados.some(e => e.ocupado)) return false
    return !estados.some(e => e.sucio) || window.confirm('Tienes cambios sin guardar. ¿Quieres descartarlos y continuar?')
  }, [])
  useEffect(() => {
    if (!resumen.sucio && !resumen.ocupado) return
    const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = 'Hay cambios sin guardar o una operación en curso.' }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [resumen.sucio, resumen.ocupado])
  return useMemo(() => ({ ...resumen, reportar, puedeSalir }), [resumen, reportar, puedeSalir])
}
export function useProteccionEdicion(): ProteccionEdicion {
  const contexto = useContext(ContextoEdicion)
  if (!contexto) throw new Error('Falta la protección de edición.')
  return contexto
}
export function useProteccionFormulario(sucio: boolean, ocupado: boolean) {
  const { reportar } = useProteccionEdicion(), id = useId()
  useEffect(() => {
    reportar(id, { sucio, ocupado })
    return () => reportar(id, null)
  }, [reportar, id, sucio, ocupado])
}
