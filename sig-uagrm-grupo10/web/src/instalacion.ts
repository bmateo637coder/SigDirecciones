interface SolicitudInstalacion extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const modoApp = window.matchMedia('(display-mode: standalone)')
const esApp = () => modoApp.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
let estado = { instalada: esApp(), solicitud: null as SolicitudInstalacion | null }
const oyentes = new Set<() => void>()
let iniciado = false

function publicar(nuevo: typeof estado) {
  estado = nuevo
  oyentes.forEach(avisar => avisar())
}

// Se escucha antes de cargar los datos: el navegador puede ofrecer la instalación
// mientras la pantalla inicial todavía está esperando a Supabase.
export function iniciarInstalacion() {
  if (iniciado) return
  iniciado = true
  window.addEventListener('beforeinstallprompt', evento => {
    evento.preventDefault()
    publicar({ instalada: esApp(), solicitud: evento as SolicitudInstalacion })
  })
  window.addEventListener('appinstalled', () => publicar({ instalada: true, solicitud: null }))
  modoApp.addEventListener('change', () => publicar({ instalada: esApp(), solicitud: null }))
}

export const leerInstalacion = () => estado
export function suscribirInstalacion(avisar: () => void) {
  oyentes.add(avisar)
  return () => { oyentes.delete(avisar) }
}
export function tomarSolicitudInstalacion() {
  const solicitud = estado.solicitud
  // Cada evento nativo admite una sola llamada a prompt().
  publicar({ ...estado, solicitud: null })
  return solicitud
}
