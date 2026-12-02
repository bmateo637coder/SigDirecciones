import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { Datos, Elemento } from './modelo'
import { actualizarOficina, crearOficina } from './administracion'
import { coordenadas, dentroSede, type NuevaOficina } from './ubicacion'
import { esOficinaCarrera } from './directorio'
import { useProteccionEdicion, useProteccionFormulario } from './edicion'
import { useCampo } from './contextoCampo'
import { guardarPendiente, type PendienteCampo } from './colaCampo'
import PendientesCampo from './PendientesCampo'

const EditorPunto = lazy(() => import('./EditorPunto'))
const vacio = (): NuevaOficina => ({ unidadId: 0, sedeId: 0, edificioId: null, codigo: '', nombre: '', latitud: '', longitud: '', piso: '', referencia: '', telefono: '', horario: '', verificada: false })
export default function RegistrarOficina({ datos, actualizado }: { datos: Datos; actualizado: () => Promise<void> }) {
  const campo = useCampo()
  const copiaValida = datos.meta.origen === 'Supabase' || datos.meta.origen === 'Copia pública de Supabase'
  const facultades = datos.unidades.filter(u => u.tipo === 'facultad').sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))
  const [facultad, setFacultad] = useState('')
  const facultadActual = facultades.find(f => f.codigo === facultad)
  const carreras = datos.unidades.filter(u => u.tipo === 'carrera' && u.grupo_id === 10 && u.padre_id === facultadActual?.id).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))
  const sedes = datos.features.filter(f => f.properties.capa === 'sede')
  const [form, setForm] = useState(vacio), [oficinaId, setOficinaId] = useState('')
  const [pendienteId, setPendienteId] = useState('')
  const pendiente = campo.pendientes.find(p => p.id === pendienteId)
  const [ocupado, setOcupado] = useState(false), [guardada, setGuardada] = useState(false), [sucio, setSucio] = useState(false)
  const [error, setError] = useState(''), [mensaje, setMensaje] = useState(''), [gps, setGps] = useState(false)
  useProteccionFormulario(sucio && !guardada, ocupado)
  const proteccion = useProteccionEdicion(), bloqueado = ocupado || proteccion.ocupado
  const turnoGPS = useRef(0), aviso = useRef<HTMLParagraphElement>(null)
  useEffect(() => () => { turnoGPS.current++ }, [])
  useEffect(() => { if (error) aviso.current?.focus() }, [error])
  const oficinasDe = (id: number) => datos.features.filter(f => f.properties.unidad_id === id && esOficinaCarrera(datos, f))
  const oficinas = oficinasDe(form.unidadId)
  const original = pendiente?.original || oficinas.find(f => String(f.properties.id) === oficinaId)
  const sede = sedes.find(s => s.properties.id === form.sedeId)
  const edificios = datos.features.filter(f => f.properties.capa === 'edificio' && f.properties.sede_id === form.sedeId)
  const punto = coordenadas(form.latitud, form.longitud)
  const valido = punto && sede && dentroSede(punto, sede) ? punto : null
  const cancelarGPS = () => { turnoGPS.current++; setGps(false) }
  const puedeCambiar = () => !sucio || guardada || window.confirm('Tienes cambios sin guardar. ¿Quieres descartarlos y cambiar de selección?')
  const cargar = (id: number, oficina?: Elemento) => {
    cancelarGPS(); setError(''); setMensaje(''); setSucio(false); setGuardada(false)
    setPendienteId('')
    setOficinaId(oficina ? String(oficina.properties.id) : '')
    const unidad = datos.unidades.find(u => u.id === id)
    if (!unidad) { setForm(vacio()); return }
    const p = oficina?.properties, coords = oficina?.geometry.type === 'Point' ? oficina.geometry.coordinates : null
    let codigo = `${unidad.codigo}-DIR`, n = 2
    while (!oficina && datos.features.some(f => f.properties.capa === 'ambiente' && f.properties.codigo === codigo)) codigo = `${unidad.codigo}-DIR-${n++}`
    setForm({ unidadId: id, sedeId: Number(p?.sede_id || sedes.find(s => s.properties.codigo === 'CU')?.properties.id || 0), edificioId: p?.edificio_id ? Number(p.edificio_id) : null,
      codigo: p?.codigo || codigo, nombre: String(p?.nombre || `Dirección de ${unidad.nombre}`), latitud: coords ? String(coords[1]) : '', longitud: coords ? String(coords[0]) : '',
      piso: p?.piso == null ? '' : String(p.piso), referencia: String(p?.referencia || ''), telefono: String(p?.telefono || ''), horario: String(p?.horario || ''), verificada: false })
  }
  const cargarPendiente = (p: PendienteCampo) => {
    cancelarGPS(); setError(''); setMensaje('Captura local. Corrige los datos y vuelve a guardar en este teléfono.'); setGuardada(false); setSucio(false)
    const unidad = datos.unidades.find(u => u.id === p.form.unidadId)
    setFacultad(String(datos.unidades.find(u => u.id === unidad?.padre_id)?.codigo || ''))
    setPendienteId(p.id); setOficinaId(p.original ? String(p.original.properties.id) : ''); setForm({ ...p.form, verificada: false })
  }
  const elegirCarrera = (id: number) => {
    if (!puedeCambiar()) return
    const local = campo.pendientes.find(p => p.form.unidadId === id && p.estado !== 'conflicto')
    if (local) cargarPendiente(local); else cargar(id, oficinasDe(id)[0])
  }
  const cambiar = <K extends keyof NuevaOficina>(campo: K, valor: NuevaOficina[K]) => {
    cancelarGPS(); setError(''); setMensaje(''); setSucio(true)
    setForm(f => ({ ...f, [campo]: valor, ...(['latitud', 'longitud'].includes(campo) ? { verificada: false } : {}) }))
  }
  const mover = (p: [number, number]) => {
    if (bloqueado || guardada) return
    if (!sede || !dentroSede(p, sede)) { setError('Selecciona un punto dentro de la sede. No se cambió la ubicación.'); return }
    cancelarGPS(); setMensaje(''); setError(''); setSucio(true)
    setForm(f => ({ ...f, latitud: String(p[1]), longitud: String(p[0]), verificada: false }))
  }
  const ubicar = () => {
    if (!navigator.geolocation || !window.isSecureContext) { setError('El GPS requiere HTTPS o localhost. También puedes escribir las coordenadas o marcar el mapa.'); return }
    const turno = ++turnoGPS.current
    setGps(true); setError(''); setMensaje('Solicitando tu ubicación; todavía no se guardará.')
    try { navigator.geolocation.getCurrentPosition(p => {
      if (turno !== turnoGPS.current) return
      setGps(false); setMensaje('')
      const coords = coordenadas(String(p.coords.latitude), String(p.coords.longitude))
      if (!coords || !Number.isFinite(p.timestamp) || Math.abs(Date.now() - p.timestamp) > 30000 || !Number.isFinite(p.coords.accuracy) || p.coords.accuracy < 0) { setError('El GPS no entregó una lectura válida y reciente. Escribe las coordenadas o vuelve a intentarlo.'); return }
      if (!sede || !dentroSede(coords, sede)) { setError('Tu GPS está fuera de la sede seleccionada. Si no estás en la oficina, escribe sus coordenadas o márcala en el mapa.'); return }
      mover(coords); setMensaje(`Precisión GPS: ±${Math.round(p.coords.accuracy)} m.${p.coords.accuracy > 25 ? ' Precisión baja: revisa el punto antes de guardarlo.' : ''}`)
    }, () => { if (turno === turnoGPS.current) { setGps(false); setMensaje(''); setError('No se pudo obtener el GPS. Puedes escribir latitud y longitud o marcar la oficina en el mapa.') } }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 })
    } catch { setGps(false); setMensaje(''); setError('No se pudo iniciar el GPS. Usa las coordenadas o el mapa.') }
  }
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); if (bloqueado || guardada) return; cancelarGPS(); setOcupado(true); setError(''); setMensaje('')
    try {
      if (!copiaValida) throw new Error('Falta la copia de MapDir de este teléfono. Recarga los datos con internet antes de capturar oficinas.')
      if (pendienteId && !pendiente) throw new Error('Esta captura ya se sincronizó o fue descartada. Selecciona la carrera de nuevo para editar la oficina compartida.')
      if (oficinaId && !original) throw new Error('Recarga los datos antes de editar esta oficina.')
      if (campo.disponible && campo.acceso) {
        const local = await guardarPendiente(datos, campo.acceso.id, form, original || null, pendiente)
        setPendienteId(local.id); setForm({ ...local.form }); setGuardada(true); setSucio(false)
        setMensaje('Ubicación guardada en este teléfono. Pendiente de sincronizar; puedes registrar otra carrera.')
        await campo.refrescar()
        return
      }
      const resultado = original ? await actualizarOficina(datos, form, original) : await crearOficina(datos, form)
      setOficinaId(String(resultado.id)); setGuardada(true); setSucio(false)
      setMensaje(`Ubicación guardada: ${resultado.codigo}. Actualizando mapa y directorio…`)
      await actualizado()
      setMensaje(`Ubicación guardada: ${resultado.codigo}. Puedes consultar el mapa o registrar otra carrera.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar. Tus datos siguen en el formulario.') } finally { setOcupado(false) }
  }
  return <><PendientesCampo editar={cargarPendiente} /><form className="form-admin registro-gps" onSubmit={e => void enviar(e)} aria-label="Registrar ubicación de una carrera">
    <h2>Ubicaciones GPS de las direcciones de carrera</h2><p>Elige una facultad y después la carrera cuya oficina quieres ubicar. Aquí puedes registrar una ubicación nueva o corregir una ya guardada.</p>
    <div className="grilla-admin seleccion-gps">
      <label>1. Facultad<select aria-label="Facultad de la carrera" disabled={bloqueado} value={facultad} onChange={e => { if (puedeCambiar()) { setFacultad(e.target.value); cargar(0) } }}><option value="">Seleccionar facultad…</option>{facultades.map(f => <option key={f.id} value={f.codigo}>{f.codigo} · {f.nombre}</option>)}</select></label>
      <label>2. Carrera<select aria-label="Carrera" disabled={!facultad || bloqueado} value={form.unidadId || ''} onChange={e => elegirCarrera(Number(e.target.value))}><option value="">{facultad ? 'Seleccionar carrera…' : 'Primero elige una facultad'}</option>{carreras.map(c => <option key={c.id} value={c.id}>{c.nombre} · {campo.pendientes.some(p => p.form.unidadId === c.id) ? 'Captura en este teléfono' : oficinasDe(c.id).length ? 'GPS guardado' : 'GPS pendiente'}</option>)}</select></label>
    </div>
    {!form.unidadId && facultad && <div className="carreras-gps">{carreras.map(c => <button type="button" key={c.id} disabled={bloqueado} onClick={() => elegirCarrera(c.id)}><strong>{c.nombre}</strong><span>{c.codigo}</span><span>{oficinasDe(c.id).length ? 'Editar ubicación GPS' : 'Registrar ubicación GPS'}</span></button>)}{carreras.length === 0 && <p>No hay carreras disponibles de esta facultad.</p>}</div>}
    {!form.unidadId && <p className="ayuda-gps">Las coordenadas se guardan en la oficina de una carrera. Al seleccionarla aparecerán aquí el mapa, los campos GPS y el botón de guardar.</p>}
    {Boolean(form.unidadId) && <>
      <div className="cabecera-oficina"><h3>3. {original ? 'Editar la ubicación guardada' : 'Registrar la ubicación de la oficina'}</h3><p><strong>{datos.unidades.find(u => u.id === form.unidadId)?.nombre}</strong> · {facultad}</p></div>
      {oficinas.length > 0 && <div className="oficinas-existentes"><label>Oficina de esta carrera<select aria-label="Oficina de esta carrera" value={oficinaId} disabled={bloqueado} onChange={e => { if (puedeCambiar()) cargar(form.unidadId, oficinas.find(f => String(f.properties.id) === e.target.value)) }}>
        {!oficinaId && <option value="">Nueva oficina adicional</option>}{oficinas.map(o => <option key={o.properties.id} value={o.properties.id}>{o.properties.codigo} · {o.properties.nombre}</option>)}
      </select></label><button type="button" disabled={bloqueado || !oficinaId} onClick={() => { if (puedeCambiar()) cargar(form.unidadId) }}>Añadir otra oficina de esta carrera</button></div>}
      <fieldset disabled={bloqueado || guardada || !copiaValida || (!campo.online && !campo.disponible)}><legend>Ubicación de la oficina</legend>
        <label>Sede de la oficina<select aria-label="Sede de la oficina" required value={form.sedeId || ''} onChange={e => { cancelarGPS(); setSucio(true); setError(''); setMensaje(''); setForm(f => ({ ...f, sedeId: Number(e.target.value), edificioId: null, latitud: '', longitud: '', verificada: false })) }}><option value="">Seleccionar sede…</option>{sedes.map(s => <option key={s.properties.id} value={s.properties.id}>{s.properties.nombre}</option>)}</select></label>
        <p>Escribe las coordenadas, pulsa el mapa o utiliza el GPS si estás físicamente en la oficina. Revisa el punto y luego guarda.</p>
        <div className="grilla-admin coordenadas-gps"><label>Latitud GPS<input required inputMode="decimal" placeholder="Latitud en grados decimales" value={form.latitud} onChange={e => cambiar('latitud', e.target.value)} /></label><label>Longitud GPS<input required inputMode="decimal" placeholder="Longitud en grados decimales" value={form.longitud} onChange={e => cambiar('longitud', e.target.value)} /></label></div>
        <button type="button" onClick={gps ? () => { cancelarGPS(); setMensaje('Lectura GPS cancelada. Puedes escribir las coordenadas o marcar el mapa.') } : ubicar}>{gps ? 'Cancelar lectura GPS' : 'Usar mi GPS para esta oficina'}</button>
        {sede && <Suspense fallback={<p>Cargando mapa de ubicación…</p>}><EditorPunto key={`${form.sedeId}:${form.unidadId}:${oficinaId}`} punto={valido} mover={mover} bloqueado={bloqueado || guardada || !copiaValida || (!campo.online && !campo.disponible)} sede={sede} edificios={edificios} edificio={edificios.find(f => f.properties.id === form.edificioId)} /></Suspense>}
        <p>Formato WGS84, grados decimales. Conserva los signos negativos. Si tienes coordenadas UTM, conviértelas antes de pegarlas.</p>
        <label>Nombre de oficina<input required maxLength={250} value={form.nombre} onChange={e => cambiar('nombre', e.target.value)} /></label><label>Código de oficina<input readOnly value={form.codigo} /></label>
        <details><summary>Edificio, piso, referencia y contacto (opcional)</summary><div className="grilla-admin">
          <label>Edificio de la oficina<select aria-label="Edificio de la oficina" value={form.edificioId || ''} onChange={e => cambiar('edificioId', e.target.value ? Number(e.target.value) : null)}><option value="">Sin edificio asignado</option>{edificios.map(f => <option key={f.properties.id} value={f.properties.id}>{f.properties.codigo} · {f.properties.nombre}</option>)}</select></label>
          <label>Piso de oficina<input inputMode="numeric" value={form.piso} onChange={e => cambiar('piso', e.target.value)} placeholder="Planta baja = 0" /></label><label>Referencia de oficina<input maxLength={2000} value={form.referencia} onChange={e => cambiar('referencia', e.target.value)} /></label><label>Teléfono de oficina<input type="tel" maxLength={100} value={form.telefono} onChange={e => cambiar('telefono', e.target.value)} /></label><label>Horario de oficina<input maxLength={500} value={form.horario} onChange={e => cambiar('horario', e.target.value)} /></label>
        </div></details>
        <label className="control-capa"><input type="checkbox" checked={form.verificada} onChange={e => cambiar('verificada', e.target.checked)} />Confirmo que verifiqué esta oficina en campo hoy</label>
        {Boolean(original?.properties.verificado_en) && <p>Verificación anterior: {String(original?.properties.verificado_en)}. Si cambias el punto, debes verificarlo de nuevo.</p>}
        <div className="acciones-gps"><button className="boton-principal" type="submit">{ocupado ? 'Guardando ubicación…' : guardada ? 'Ubicación guardada' : campo.disponible ? 'Guardar en este teléfono' : 'Guardar ubicación'}</button></div>
      </fieldset>
      {guardada && (original || pendiente) && <button type="button" disabled={bloqueado} onClick={() => pendiente ? cargarPendiente(pendiente) : cargar(form.unidadId, original)}>Editar esta ubicación</button>}
      {!campo.online && !campo.disponible && <p role="alert">Este teléfono necesita habilitarse con internet antes de poder guardar capturas sin conexión.</p>}
      {!copiaValida && <p role="alert">No está disponible la copia de MapDir. Recarga los datos con internet antes de capturar oficinas.</p>}
    </>}
    {error && <p ref={aviso} tabIndex={-1} role="alert" className="aviso-gps">{error}</p>}{mensaje && <p role="status" className={guardada ? 'guardado-gps' : ''}>{guardada && pendienteId && !pendiente && datos.features.some(f => f.properties.capa === 'ambiente' && f.properties.codigo === form.codigo) ? 'Ubicación sincronizada. Ya está disponible en el mapa compartido.' : mensaje}</p>}
  </form></>
}
