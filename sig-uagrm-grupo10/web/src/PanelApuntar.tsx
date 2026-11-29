import { useEffect, useRef, useState } from 'react'
import type { Datos, Lugar } from './modelo'
import { consultarDireccion } from './datos'
import { rumboEvento, type Cercano, type Posicion } from './apuntar'

export interface Mirada { posicion: Posicion; rumbo: number | null }
const consultaInicial = { clave: '', resultados: [] as Cercano[], cargando: false, error: '' }
export default function PanelApuntar({ datos, ver, cambiar }: { datos: Datos; ver: (l: Lugar) => void; cambiar: (m: Mirada | null) => void }) {
  const [activo, setActivo] = useState(false)
  const [posicion, setPosicion] = useState<Posicion | null>(null)
  const [rumbo, setRumbo] = useState<number | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')
  const [consulta, setConsulta] = useState(consultaInicial)
  const clave = activo && posicion ? `${posicion.lon}:${posicion.lat}:${rumbo}` : ''
  const lista = clave && consulta.clave === clave ? consulta.resultados : []
  const cargando = Boolean(clave) && (consulta.clave !== clave || consulta.cargando)
  const errorVisible = error || (clave && consulta.clave === clave ? consulta.error : '')
  const cancelar = useRef<() => void>(() => {})
  const secuencia = useRef(0)
  const ultimaPosicion = useRef(0)
  const detener = () => { secuencia.current++; cancelar.current(); cancelar.current = () => {}; ultimaPosicion.current = 0; setActivo(false); setPosicion(null); setRumbo(null); setConsulta(consultaInicial); setError(''); setMensaje('Seguimiento detenido.'); cambiar(null) }
  useEffect(() => () => { secuencia.current++; cancelar.current(); cambiar(null) }, [cambiar])
  const iniciar = async () => {
    detener(); setError(''); setMensaje('Solicitando permisos…')
    const turno = ++secuencia.current
    if (!window.isSecureContext || !navigator.geolocation) { setMensaje('Seguimiento no disponible.'); setError('El GPS necesita HTTPS o localhost y un navegador compatible.'); return }
    setActivo(true)
    const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: (absolute?: boolean) => Promise<string> }
    let permisoBrujula = true
    try {
      if (sensor?.requestPermission && await sensor.requestPermission(true) !== 'granted') { permisoBrujula = false; setMensaje('Brújula denegada. Se mostrarán los lugares más cercanos.') }
      else setMensaje('Sostén el celular horizontal con la parte superior hacia el lugar. Sin rumbo válido se muestran los más cercanos.')
    } catch { permisoBrujula = false; setMensaje('Brújula no disponible. Se mostrarán los lugares más cercanos.') }
    if (turno !== secuencia.current) return
    if (document.hidden) { detener(); return }
    const orientar = (e: DeviceOrientationEvent) => {
      const r = rumboEvento(e, screen.orientation?.angle || 0)
      if (r !== null) setRumbo(previous => previous === null || Math.abs(previous - r) >= 3 ? Math.round(r) % 360 : previous)
      return r !== null
    }
    let ultimaOrientacion = Date.now()
    const recibir = (e: DeviceOrientationEvent) => { if (turno === secuencia.current && orientar(e)) ultimaOrientacion = Date.now() }
    if (permisoBrujula) {
      window.addEventListener('deviceorientationabsolute', recibir)
      window.addEventListener('deviceorientation', recibir)
    }
    const invalidarPosicion = (mensaje: string) => { ultimaPosicion.current = 0; setError(mensaje); setPosicion(null); cambiar(null) }
    let watch: number
    try { watch = navigator.geolocation.watchPosition(p => {
      if (turno !== secuencia.current) return
      if (!Number.isFinite(p.timestamp) || Date.now() - p.timestamp > 30000) { invalidarPosicion('La lectura GPS es antigua. Espera una posición nueva.'); return }
      const { longitude: lon, latitude: lat, accuracy: precision } = p.coords
      if (![lon, lat, precision].every(Number.isFinite) || Math.abs(lon) > 180 || Math.abs(lat) > 90 || precision < 0) { invalidarPosicion('El GPS devolvió una lectura inválida.'); return }
      ultimaPosicion.current = p.timestamp
      setError(''); setPosicion({ lon, lat, precision })
    }, e => { if (turno === secuencia.current) invalidarPosicion(e.code === 1 ? 'Permiso GPS denegado. Actívalo en los permisos del navegador.' : 'No se pudo obtener GPS. Detén y vuelve a activar el modo.') }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
    } catch {
      window.removeEventListener('deviceorientationabsolute', recibir); window.removeEventListener('deviceorientation', recibir)
      detener(); setError('No se pudo iniciar el GPS. Revisa los permisos del navegador.'); return
    }
    const timer = window.setInterval(() => {
      if (Date.now() - ultimaOrientacion > 10000) setRumbo(null)
      if (ultimaPosicion.current && Date.now() - ultimaPosicion.current > 30000) invalidarPosicion('La posición GPS dejó de actualizarse. Espera una lectura nueva o reinicia el seguimiento.')
    }, 2000)
    const ocultar = () => { if (document.hidden) { detener(); setMensaje('Seguimiento detenido al salir de la pantalla. Actívalo para continuar.') } }
    document.addEventListener('visibilitychange', ocultar)
    cancelar.current = () => { navigator.geolocation.clearWatch(watch); clearInterval(timer); window.removeEventListener('deviceorientationabsolute', recibir); window.removeEventListener('deviceorientation', recibir); document.removeEventListener('visibilitychange', ocultar) }
  }
  useEffect(() => {
    if (!posicion || !activo) return
    cambiar({ posicion, rumbo })
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setConsulta({ clave, resultados: [], cargando: true, error: '' })
      consultarDireccion(datos, posicion, rumbo, controller.signal).then(resultados => {
        if (!controller.signal.aborted) setConsulta({ clave, resultados, cargando: false, error: '' })
      }).catch(e => { if (!controller.signal.aborted) setConsulta({ clave, resultados: [], cargando: false, error: e.message }) })
    }, 350)
    return () => { clearTimeout(timer); controller.abort() }
  }, [datos, posicion, rumbo, activo, cambiar, clave])
  const central = lista.reduce<Cercano | null>((mejor, p) => !mejor || Math.abs(p.rumbo_relativo || 0) < Math.abs(mejor.rumbo_relativo || 0) ? p : mejor, null)
  const fichaCentral = central ? datos.features.find(f => f.properties.capa === central.capa && f.properties.id === central.id)?.properties : null
  const abrir = (p: Cercano) => { const f = datos.features.find(f => f.properties.capa === p.capa && f.properties.id === p.id); if (f) ver(f.properties) }
  return <section className="panel-fase5"><span className="eyebrow">Punto 21 · GPS y brújula</span><h1>Apuntar con el celular</h1><p>Radio de 80 m y apertura de 30°. La ubicación se usa durante esta sesión y no se guarda.</p>
    <button className="boton-principal" onClick={activo ? detener : () => void iniciar()}>{activo ? 'Detener sensores' : 'Activar GPS y brújula'}</button>
    <p role="status">{mensaje}</p>{errorVisible && <p role="alert">{errorVisible}</p>}
    {posicion && <p>Precisión: ±{Math.round(posicion.precision)} m. {rumbo === null ? 'Sin brújula: lo más cercano a mí.' : `Rumbo: ${rumbo}°.`}{posicion.precision > 25 && <strong> Precisión baja: acércate a un espacio abierto.</strong>}</p>}
    {cargando && <p role="status">Consultando lugares…</p>}
    {central && <div className="nota-levantamiento"><div><strong>{rumbo === null ? 'Más cercano' : 'Más cerca del centro del cono'}</strong><p>{central.nombre} · {central.distancia_m.toFixed(1)} m</p>{fichaCentral && <dl>{['unidad', 'responsable', 'cargo_responsable', 'edificio', 'piso', 'referencia', 'horario', 'telefono'].map(c => fichaCentral[c] !== null && fichaCentral[c] !== undefined && fichaCentral[c] !== '' ? <div key={c}><dt>{c.replaceAll('_', ' ')}</dt><dd>{String(fichaCentral[c])}</dd></div> : null)}<div><dt>Verificación</dt><dd>{fichaCentral.verificado_en ? String(fichaCentral.verificado_en) : 'Sin verificar en campo'}</dd></div></dl>}<button className="texto-boton" onClick={() => abrir(central)}>Abrir ficha destacada</button></div></div>}
    <ul className="lista-apuntar">{lista.map(p => <li key={`${p.capa}:${p.id}`}><button onClick={() => abrir(p)}><span style={{ display: 'inline-block', transform: `rotate(${p.rumbo_relativo || 0}deg)` }} aria-hidden="true">↑</span> {p.nombre}<small>{p.codigo} · {p.distancia_m.toFixed(1)} m{p.rumbo_relativo !== null ? ` · ${p.rumbo_relativo.toFixed(0)}° relativos` : ''}</small></button></li>)}</ul>
    {activo && posicion && !lista.length && !cargando && !errorVisible && <p>No hay ambientes o puntos de interés registrados en este radio y dirección. Las oficinas siguen pendientes de levantamiento.</p>}
  </section>
}
