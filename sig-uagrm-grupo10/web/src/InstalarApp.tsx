import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Download, X } from 'lucide-react'
import { leerInstalacion, suscribirInstalacion, tomarSolicitudInstalacion } from './instalacion'

export default function InstalarApp() {
  const { instalada, solicitud } = useSyncExternalStore(suscribirInstalacion, leerInstalacion)
  const dialogo = useRef<HTMLDialogElement>(null)
  const [ocupado, setOcupado] = useState(false)
  const [aviso, setAviso] = useState('')
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const android = /Android/.test(navigator.userAgent)

  useEffect(() => { if (instalada) dialogo.current?.close() }, [instalada])

  const abrirAyuda = () => dialogo.current?.showModal()
  const instalar = async () => {
    const evento = tomarSolicitudInstalacion()
    setAviso('')
    if (!evento) { abrirAyuda(); return }
    setOcupado(true)
    try {
      await evento.prompt()
      const resultado = await evento.userChoice
      if (resultado.outcome === 'accepted') {
        setAviso('Solicitud aceptada. Completa la instalación en el navegador.')
      } else {
        setAviso('Cancelaste la instalación. Puedes instalarla desde el menú del navegador siguiendo estos pasos.')
        abrirAyuda()
      }
    } catch {
      setAviso('No se pudo abrir la instalación automática. Puedes usar el menú del navegador siguiendo estos pasos.')
      abrirAyuda()
    } finally { setOcupado(false) }
  }

  return <>
    {instalada ? <span className="app-instalada" role="status">App instalada</span> : <button className="instalar-app" aria-label="Instalar Mapa UAGRM" aria-haspopup="dialog" disabled={ocupado} onClick={() => void instalar()}><Download size={17} aria-hidden="true" />{ocupado ? 'Instalando…' : 'Instalar app'}</button>}
    {aviso && !instalada && <span className="aviso-instalacion" role="status">{aviso}</span>}
    <dialog ref={dialogo} className="dialogo-instalacion" aria-labelledby="titulo-instalacion" aria-describedby="descripcion-instalacion">
      <div className="instalacion-cabecera"><h2 id="titulo-instalacion">Instalar Mapa UAGRM</h2><button aria-label="Cerrar instrucciones de instalación" onClick={() => dialogo.current?.close()}><X size={21} /></button></div>
      <p id="descripcion-instalacion">Abre el mapa desde un ícono en tu pantalla de inicio, como una app.</p>
      {aviso && <p role="status">{aviso}</p>}
      {solicitud && <button className="instalar-app" disabled={ocupado} onClick={() => void instalar()}>Instalar ahora</button>}
      <details open={android}><summary>Android</summary><ol><li>Abre este enlace en Chrome.</li><li>Toca el menú de tres puntos (⋮).</li><li>Elige <strong>Instalar aplicación</strong> o <strong>Añadir a pantalla de inicio</strong> y confirma.</li></ol></details>
      <details open={ios}><summary>iPhone o iPad</summary><ol><li>Abre este enlace en Safari.</li><li>Toca <strong>Compartir</strong>.</li><li>Elige <strong>Añadir a pantalla de inicio</strong> y luego <strong>Añadir</strong>.</li></ol></details>
      <details open={!ios && !android}><summary>Computadora</summary><p>En Chrome o Edge, usa el ícono de instalación de la barra de direcciones o la opción de instalar del menú del navegador. En Safari, usa Archivo → Añadir al Dock.</p></details>
      <p>Si abriste el enlace desde WhatsApp u otra app, elige abrirlo en tu navegador. Si ya la instalaste, busca <strong>Mapa UAGRM</strong> entre tus aplicaciones.</p>
      <p className="instalacion-nota">Para capturar GPS sin internet, después de instalar inicia sesión y habilita este teléfono desde Administrar.</p>
      <button className="boton-principal" onClick={() => dialogo.current?.close()}>Entendido</button>
    </dialog>
  </>
}
