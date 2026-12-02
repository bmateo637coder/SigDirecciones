import { createContext, useContext } from 'react'
import type { AccesoCampo } from './sesionCampo'
import type { PendienteCampo } from './colaCampo'

export interface EstadoCampo {
  acceso: AccesoCampo | null; habilitado: AccesoCampo | null; disponible: boolean; online: boolean
  pendientes: PendienteCampo[]; sincronizando: boolean; mensaje: string; error: string
  continuar: () => void; bloquear: () => void; refrescar: () => Promise<void>; sincronizar: () => Promise<void>
}
export const ContextoCampo = createContext<EstadoCampo | null>(null)
export function useCampo() {
  const value = useContext(ContextoCampo)
  if (!value) throw new Error('Falta el modo de campo.')
  return value
}
