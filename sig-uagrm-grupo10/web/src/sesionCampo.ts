import type { Session } from '@supabase/supabase-js'

// Cada proyecto y origen tiene su propio acceso. Nunca se guarda la contraseña.
const prefijo = `uagrm-campo-v1:${import.meta.env.VITE_SUPABASE_URL || 'local'}`
const claveAcceso = `${prefijo}:acceso`
const claveRecordar = `${prefijo}:recordar`
export interface AccesoCampo { id: string; email: string }
const memoria = new Map<string, string>()
export const eventoCampo = 'uagrm-campo-cambio'
const canal = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('uagrm-campo-v1') : null
canal?.addEventListener('message', () => window.dispatchEvent(new Event(eventoCampo)))
export function avisarCampo() { window.dispatchEvent(new Event(eventoCampo)); canal?.postMessage('cambio') }
export function equipoHabilitado() {
  try { return localStorage.getItem(claveRecordar) === 'si' } catch { return false }
}
export function recordarEquipo(recordar: boolean) {
  if (recordar) localStorage.setItem(claveRecordar, 'si')
  else {
    try {
      const actual = localStorage.getItem(`${prefijo}:sesion`)
      if (actual) memoria.set('sesion', actual)
      localStorage.removeItem(claveRecordar); localStorage.removeItem(claveAcceso); localStorage.removeItem(`${prefijo}:sesion`)
    } catch { /* Puede seguir usando la sesión en memoria. */ }
  }
}
export function leerAcceso(): AccesoCampo | null {
  try {
    if (!equipoHabilitado()) return null
    const a = JSON.parse(localStorage.getItem(claveAcceso) || 'null')
    return a && typeof a.id === 'string' && typeof a.email === 'string' ? a : null
  } catch { return null }
}
export function autorizarEquipo(session: Session) {
  if (!equipoHabilitado()) return
  localStorage.setItem(claveAcceso, JSON.stringify({ id: session.user.id, email: session.user.email || '' }))
  avisarCampo()
  // Es una solicitud al navegador; la aplicación no puede garantizar que no desaloje datos.
  void navigator.storage?.persist?.().catch(() => {})
}
export function olvidarEquipo() { recordarEquipo(false); almacenamientoSesion.removeItem('sesion'); avisarCampo() }
export const almacenamientoSesion = {
  getItem(clave: string) {
    try { return equipoHabilitado() ? localStorage.getItem(`${prefijo}:${clave}`) : memoria.get(clave) ?? null }
    catch { return null }
  },
  setItem(clave: string, valor: string) {
    if (equipoHabilitado()) { localStorage.setItem(`${prefijo}:${clave}`, valor); memoria.delete(clave) }
    else memoria.set(clave, valor)
  },
  removeItem(clave: string) { memoria.delete(clave); try { localStorage.removeItem(`${prefijo}:${clave}`) } catch { /* Sesión de memoria borrada. */ } },
}
