/// <reference types="vite-plugin-pwa/react" />
import { useEffect, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { version } from '../package.json'

interface InstalarEvento extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
export default function Pwa() {
  const [instalar, setInstalar] = useState<InstalarEvento | null>(null)
  const [sinRed, setSinRed] = useState(!navigator.onLine)
  const registro = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const [comprobando, setComprobando] = useState(false), [aviso, setAviso] = useState('')
  const { offlineReady: [lista, setLista], needRefresh: [actualizacion, setActualizacion], updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_url, r) => { registro.current = r; void r?.update().catch(() => {}) },
  })
  const buscar = async () => {
    setComprobando(true); setAviso('')
    try {
      if (!registro.current) { setAviso('La comprobación de actualizaciones estará disponible en la versión publicada.'); return }
      await registro.current.update()
      if (registro.current.waiting) setActualizacion(true)
      setAviso('Comprobación completada. Si hay una nueva versión, pulsa Actualizar aplicación.')
    } catch { setAviso('No se pudo comprobar la actualización. Revisa tu conexión y vuelve a intentarlo.') } finally { setComprobando(false) }
  }
  useEffect(() => {
    const ofrecer = (e: Event) => { e.preventDefault(); setInstalar(e as InstalarEvento) }
    const red = () => setSinRed(!navigator.onLine)
    const instalada = () => setInstalar(null)
    const revisarVersion = () => { void registro.current?.update().catch(() => {}) }
    window.addEventListener('beforeinstallprompt', ofrecer)
    window.addEventListener('appinstalled', instalada)
    window.addEventListener('online', red); window.addEventListener('offline', red)
    window.addEventListener('focus', revisarVersion)
    return () => { window.removeEventListener('beforeinstallprompt', ofrecer); window.removeEventListener('appinstalled', instalada); window.removeEventListener('online', red); window.removeEventListener('offline', red); window.removeEventListener('focus', revisarVersion) }
  }, [])
  return <div className="estado-pwa" aria-label="Estado de la aplicación">
    <span className="version-app">Versión {version}</span><button disabled={comprobando || sinRed} onClick={() => void buscar()}>{comprobando ? 'Buscando actualización…' : 'Buscar actualización'}</button>
    {aviso && <span role="status">{aviso}</span>}
    {sinRed && <span role="status">Sin conexión. Las capas de la copia local están disponibles; el mapa base, Supabase y las escrituras requieren red.</span>}
    {lista && <span role="status">Copia local lista para usar sin conexión.<button onClick={() => setLista(false)}>Entendido</button></span>}
    {instalar && <button onClick={async () => { await instalar.prompt(); await instalar.userChoice; setInstalar(null) }}>Instalar Mapa UAGRM</button>}
    {actualizacion && <span>Hay una nueva versión. Guarda tus cambios antes de actualizar.<button onClick={() => void updateServiceWorker(true)}>Actualizar aplicación</button><button onClick={() => setActualizacion(false)}>Más tarde</button></span>}
  </div>
}
