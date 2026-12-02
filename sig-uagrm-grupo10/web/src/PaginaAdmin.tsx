import { lazy, Suspense, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { clienteEditor, remoto, usaRemoto } from './datos'
import { camposAmbiente, camposUnidad, guardarAtributos, hoyLocal, leerCalidad, puntoEWKT, subirFoto, type TablaEditable } from './administracion'
import { listaTextos, type Datos, type Lugar } from './modelo'
import { dentroSede } from './ubicacion'
import { useProteccionEdicion, useProteccionFormulario } from './edicion'
import { useCampo } from './contextoCampo'
import { almacenamientoSesion, autorizarEquipo, olvidarEquipo, recordarEquipo } from './sesionCampo'

const EditorPunto = lazy(() => import('./EditorPunto'))
const RegistrarOficina = lazy(() => import('./RegistrarOficina'))
const etiquetas: Record<string, string> = { nombre: 'Nombre', sigla: 'Sigla', alias: 'Alias (separados por punto y coma)', tipo: 'Tipo de unidad', padre_id: 'Facultad de la carrera', responsable: 'Responsable', cargo_responsable: 'Cargo del responsable', descripcion: 'Descripción', servicios: 'Servicios (separados por punto y coma)', correo: 'Correo', web: 'Sitio web', tipo_ambiente_id: 'Tipo de ambiente', unidad_id: 'Unidad', edificio_id: 'Edificio', piso: 'Piso', referencia: 'Referencia', encargado: 'Encargado', telefono: 'Teléfono', horario: 'Horario', verificado_en: 'Verificado en campo' }
const nombresCalidad: Record<string, string> = { v_ambiente_fuera_de_edificio: 'Ambientes fuera de su edificio', v_via_desconectada: 'Tramos desconectados', v_entrada_sin_via: 'Entradas sin vía cercana' }
const unidadTipos = ['autoridad', 'direccion', 'departamento', 'organo_especial', 'gremio', 'postgrado', 'facultad', 'carrera', 'instituto', 'centro']
const textoError = (e: unknown) => e instanceof Error ? e.message : 'No se pudo completar la operación.'

function Editor({ tabla, registro, datos, actualizado }: { tabla: TablaEditable; registro: Lugar; datos: Datos; actualizado: () => Promise<void> }) {
  const proteccion = useProteccionEdicion()
  const feature = datos.features.find(f => f.properties.capa === 'ambiente' && f.properties.id === registro.id)
  const original = feature?.geometry.type === 'Point' ? feature.geometry.coordinates.slice(0, 2) as [number, number] : null
  const [punto, setPunto] = useState(original)
  const campos = tabla === 'unidad' ? camposUnidad : camposAmbiente.filter(c => c !== 'geom' && c !== 'sede_id')
  const [form, setForm] = useState<Record<string, string>>(() => Object.fromEntries(campos.map(c => [c, Array.isArray(registro[c]) ? listaTextos(registro[c]).join('; ') : String(registro[c] ?? '')])))
  const [ocupado, setOcupado] = useState(false)
  const [sucio, setSucio] = useState(false)
  useProteccionFormulario(sucio, ocupado)
  const bloqueado = ocupado || proteccion.ocupado
  const [mensaje, setMensaje] = useState('')
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault(); if (bloqueado) return; setOcupado(true); setMensaje('')
    try {
      const valores = Object.fromEntries(campos.map(c => [c, ['alias', 'servicios'].includes(c) ? form[c].split(';').map(s => s.trim()).filter(Boolean) : c.endsWith('_id') || c === 'piso' ? (form[c] === '' ? null : Number(form[c])) : form[c].trim() || null]))
      if (tabla === 'ambiente' && !punto) throw new Error('Indica una ubicación válida antes de guardar.')
      if (tabla === 'ambiente' && punto) {
        const sede = datos.features.find(f => f.properties.capa === 'sede' && dentroSede(punto, f))
        if (!sede) throw new Error('La oficina debe permanecer dentro del límite de una sede disponible.')
        valores.geom = puntoEWKT(...punto); valores.sede_id = sede.properties.id
      }
      await guardarAtributos(tabla, registro, valores)
      setSucio(false)
      await actualizado()
    } catch (error) { setMensaje(textoError(error)); if (original) setPunto(original) }
    finally { setOcupado(false) }
  }
  const opciones = (campo: string): { id: string; nombre: string }[] | null => {
    if (campo === 'tipo') return unidadTipos.map(t => ({ id: t, nombre: t.replaceAll('_', ' ') }))
    if (['padre_id', 'unidad_id'].includes(campo)) return datos.unidades.filter(u => campo !== 'padre_id' || (u.tipo === 'facultad' && u.id !== registro.id)).map(u => ({ id: String(u.id), nombre: `${u.codigo} · ${u.nombre}` }))
    if (campo === 'edificio_id') return datos.features.filter(f => f.properties.capa === 'edificio').map(f => ({ id: String(f.properties.id), nombre: `${f.properties.codigo} · ${f.properties.nombre || ''}` }))
    if (campo === 'tipo_ambiente_id') return datos.tipos.filter(t => t.capa === 'ambiente').map(t => ({ id: String(t.id), nombre: t.codigo }))
    return null
  }
  return <form className="form-admin" onChange={() => setSucio(true)} onSubmit={e => void enviar(e)}><h2>{registro.codigo}</h2><p>Solo Grupo 10. Los cambios se validan nuevamente en la base.</p><fieldset disabled={bloqueado}><legend>Atributos de {tabla}</legend><div className="grilla-admin">{campos.map(c => {
    const opts = opciones(c)
    return <label key={c}>{etiquetas[c]}{opts ? <select aria-label={etiquetas[c]} required={['tipo', 'tipo_ambiente_id'].includes(c)} value={form[c]} onChange={e => setForm({ ...form, [c]: e.target.value })}><option value="">Sin asignar</option>{opts.map(o => <option key={o.id} value={o.id}>{o.nombre}</option>)}</select> : <input required={c === 'nombre'} type={c === 'correo' ? 'email' : c === 'web' ? 'url' : c === 'verificado_en' ? 'date' : c === 'piso' ? 'number' : 'text'} maxLength={2000} value={form[c]} onChange={e => setForm({ ...form, [c]: e.target.value })} />}</label>
  })}</div>{tabla === 'ambiente' && <><button type="button" onClick={() => { setSucio(true); setForm({ ...form, verificado_en: hoyLocal() }) }}>Marcar verificado hoy</button>{punto && <Suspense fallback={<p>Cargando editor del punto…</p>}><EditorPunto punto={punto} bloqueado={bloqueado} mover={p => { if (bloqueado) return; setSucio(true); setPunto(p); setForm(f => ({ ...f, verificado_en: '' })) }} edificio={datos.features.find(f => f.properties.capa === 'edificio' && f.properties.id === Number(form.edificio_id))} /></Suspense>}</>}
  {tabla === 'unidad' && <p>Para registrar o corregir la ubicación de esta carrera, abre la pestaña Ubicaciones GPS.</p>}
  <button className="boton-principal" type="submit">{ocupado ? 'Guardando…' : 'Guardar cambios'}</button></fieldset>{mensaje && <p role="alert">{mensaje}</p>}</form>
}

function Fotos({ datos }: { datos: Datos }) {
  const proteccion = useProteccionEdicion()
  const elementos = datos.features.filter(f => f.properties.grupo_id === 10 && ['ambiente', 'edificio', 'area', 'punto_interes'].includes(f.properties.capa)).map(f => f.properties)
  const [elegido, setElegido] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [sucio, setSucio] = useState(false)
  useProteccionFormulario(sucio, ocupado)
  const bloqueado = ocupado || proteccion.ocupado
  const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); if (bloqueado) return; const form = e.currentTarget, campos = new FormData(form)
    const elemento = elementos.find(l => `${l.capa}:${l.id}` === elegido), file = campos.get('archivo')
    if (!elemento || !(file instanceof File)) return
    setOcupado(true); setMensaje('')
    try { await subirFoto(elemento, file, String(campos.get('tipo')), campos.get('principal') === 'on', String(campos.get('descripcion') || '')); setSucio(false); setMensaje('Foto subida y vinculada. Pulsa Recargar datos para verla en su ficha.'); form.reset(); setElegido('') }
    catch (error) { setMensaje(textoError(error)) } finally { setOcupado(false) }
  }
  return <form className="form-admin" onChange={() => setSucio(true)} onSubmit={e => void enviar(e)}><h2>Subir foto</h2><p>Una unidad no admite fotos propias. Selecciona su ambiente o un elemento físico. El código del grupo se lee de la base.</p><fieldset disabled={bloqueado}><legend>Archivo y ficha</legend><label>Elemento<select aria-label="Elemento" required value={elegido} onChange={e => setElegido(e.target.value)}><option value="">Seleccionar…</option>{elementos.map(l => <option key={`${l.capa}:${l.id}`} value={`${l.capa}:${l.id}`}>{l.codigo} · {l.nombre || l.capa}</option>)}</select></label><label>Archivo (máximo 10 MB)<input required name="archivo" type="file" accept="image/jpeg,image/png,image/webp" /></label><label>Tipo<select aria-label="Tipo de foto" name="tipo">{['fachada', 'puerta', 'interior', 'referencia'].map(t => <option key={t}>{t}</option>)}</select></label><label>Descripción<input name="descripcion" maxLength={1000} /></label><label className="control-capa"><input type="checkbox" name="principal" />Foto principal (solo si no existe otra)</label><button className="boton-principal" type="submit">{ocupado ? 'Subiendo…' : 'Subir foto'}</button></fieldset><p role="status">{mensaje}</p></form>
}

function Calidad() {
  const [resultado, setResultado] = useState<Awaited<ReturnType<typeof leerCalidad>>>([])
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const consultar = async () => { setOcupado(true); setError(''); try { setResultado(await leerCalidad()) } catch (e) { setError(textoError(e)); setResultado([]) } finally { setOcupado(false) } }
  return <section className="form-admin"><h2>Control de calidad</h2><button onClick={() => void consultar()} disabled={ocupado}>{ocupado ? 'Consultando…' : 'Consultar vistas de control'}</button>{error && <p role="alert">{error}</p>}{resultado.map(r => <details key={r.vista} open><summary>{nombresCalidad[r.vista]} · {r.total} registros</summary>{r.total === 0 ? <p>Sin incidencias en esta vista.</p> : <p>{r.filas.map(f => f.codigo).join(', ')}{r.total > r.filas.length ? ` (primeros ${r.filas.length})` : ''}</p>}</details>)}</section>
}

export default function PaginaAdmin({ datos, onDatos }: { datos: Datos; onDatos: (d: Datos) => void }) {
  const campo = useCampo()
  const proteccion = useProteccionEdicion()
  const [session, setSession] = useState<Session | null>(null)
  const [mensaje, setMensaje] = useState(''), [ocupado, setOcupado] = useState(false)
  const [vista, setVista] = useState<'gps' | 'datos' | 'fotos' | 'calidad'>('gps')
  const [tabla, setTabla] = useState<TablaEditable>('unidad'), [id, setId] = useState('')
  const [revision, setRevision] = useState(0)
  const actuales = datos
  const [recarga, setRecarga] = useState(0)
  useProteccionFormulario(false, ocupado)
  useEffect(() => {
    if (!remoto) return
    const { data } = clienteEditor().auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  const entrar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const form = e.currentTarget, values = new FormData(form); setOcupado(true); setMensaje('')
    try {
      if (!navigator.onLine) throw new Error('La primera entrada necesita internet. Si ya habilitaste este teléfono, usa Continuar sin conexión.')
      const recordar = values.get('campo') === 'on'
      if (recordar) recordarEquipo(true)
      const { data, error } = await clienteEditor().auth.signInWithPassword({ email: String(values.get('email')).trim(), password: String(values.get('password')) })
      if (error) throw new Error('No se pudo iniciar sesión. Revisa el correo, la contraseña y la conexión.')
      if (recordar && data.session) {
        // Habilitar con los ids y polígonos actuales de la base, guardados también como copia pública.
        const { cargarDatos } = await import('./datos')
        onDatos(await cargarDatos(AbortSignal.timeout(20000)))
        autorizarEquipo(data.session)
      }
      else recordarEquipo(false)
      setVista('gps'); form.reset()
    } catch (e) { setMensaje(textoError(e)) } finally { setOcupado(false) }
  }
  const salir = async () => {
    if (!proteccion.puedeSalir()) return
    setOcupado(true)
    try {
      olvidarEquipo(); campo.bloquear()
      const { error } = await clienteEditor().auth.signOut({ scope: 'local' })
      if (error) throw error
      setMensaje('Sesión cerrada y acceso sin conexión bloqueado. Los pendientes se conservan para la misma cuenta.'); setSession(null); setVista('gps'); setId('')
    } catch { setMensaje('No se pudo cerrar la sesión. Vuelve a intentarlo.') } finally { setOcupado(false) }
  }
  const actualizado = async (guardado = true) => {
    setOcupado(true)
    setMensaje(guardado ? 'Guardado en Supabase. Actualizando el mapa y el directorio…' : 'Actualizando datos…')
    try {
      const { cargarDatos } = await import('./datos')
      const nuevos = await cargarDatos(AbortSignal.timeout(20000))
      onDatos(nuevos); setRevision(n => n + 1)
      if (!guardado) setRecarga(n => n + 1)
      setMensaje(guardado ? 'Guardado. El mapa y el directorio ya están actualizados.' : 'Datos actualizados.')
    } catch {
      const texto = guardado ? 'Los cambios se guardaron, pero no se pudo actualizar la vista. Pulsa Recargar datos; no vuelvas a crear la oficina.' : 'No se pudieron recargar los datos. Revisa la conexión y vuelve a intentarlo.'
      setMensaje(texto); setId(''); throw new Error(texto)
    } finally { setOcupado(false) }
  }
  const registros = (tabla === 'unidad' ? actuales.unidades : actuales.features.filter(f => f.properties.capa === 'ambiente').map(f => f.properties)).filter(l => l.grupo_id === 10)
  const registro = registros.find(l => String(l.id) === id)
  const habilitar = async () => {
    if (!session || !campo.online || !usaRemoto(datos)) return
    try {
      recordarEquipo(true); almacenamientoSesion.setItem('sesion', JSON.stringify(session)); autorizarEquipo(session)
      setMensaje('Teléfono habilitado. Abre la aplicación una vez instalada antes de salir a campo. No borres los datos del navegador mientras haya pendientes.')
    } catch { setMensaje('No se pudo habilitar el almacenamiento. Revisa los permisos del navegador.') }
  }
  const conectado = campo.online && Boolean(session) && usaRemoto(actuales)
  return <main className="pagina-admin"><span className="eyebrow">Grupo 10 · Acceso restringido</span><h1>Administración de direcciones de carrera</h1>
    {!remoto ? <div className="form-admin"><h2>Vista local de lectura</h2><p>Esta instalación no tiene configurado MapDir. La captura de campo requiere abrir la aplicación publicada.</p></div>
      : !campo.acceso ? <div>
        {campo.habilitado && <section className="tarjeta-campo"><h2>Tu teléfono está habilitado</h2><p>Acceso local de {campo.habilitado.email}. Puedes capturar oficinas sin internet; la sincronización comprobará tu cuenta.</p><button className="boton-principal" onClick={campo.continuar}>Continuar sin conexión</button></section>}
        <form className="form-admin" onSubmit={e => void entrar(e)}><h2>Iniciar sesión</h2><p>Con internet, ingresa con la cuenta del equipo. Habilita este teléfono antes de salir a registrar oficinas.</p><fieldset disabled={ocupado || !campo.online}><legend>Credenciales</legend><label>Correo electrónico<input name="email" type="email" autoComplete="username" required /></label><label>Contraseña<input name="password" type="password" autoComplete="current-password" required /></label><label className="control-capa"><input name="campo" type="checkbox" />Habilitar este teléfono para trabajar sin conexión</label><p className="texto-suave">Solo en tu dispositivo personal. Se conserva la sesión, sin guardar tu contraseña. Quien tenga acceso al teléfono podrá abrir la captura local.</p><button className="boton-principal" type="submit">{ocupado ? 'Ingresando…' : 'Ingresar'}</button></fieldset>{!campo.online && !campo.habilitado && <p role="alert">Conecta este teléfono a internet e inicia sesión una primera vez para habilitar el modo de campo.</p>}</form>
      </div>
        : <>
          <div className="barra-admin"><p>{conectado ? 'Sesión' : 'Acceso local'}: {campo.acceso.email}</p><button disabled={ocupado || proteccion.ocupado || !campo.online} onClick={() => { if (proteccion.puedeSalir()) void actualizado(false).catch(() => {}) }}>Recargar datos</button><button disabled={ocupado || proteccion.ocupado} onClick={() => void salir()}>Cerrar sesión</button></div>
          <section className="tarjeta-campo" aria-label="Modo de campo"><h2>{campo.disponible ? 'Captura de campo habilitada' : 'Prepara tu teléfono para salir a campo'}</h2><p>{campo.disponible ? 'Guarda el GPS en este equipo. Los pendientes se enviarán al recuperar internet, con la aplicación abierta y tu sesión válida. Fotos y edición general necesitan conexión.' : 'Habilita este dispositivo con internet para conservar el acceso y capturar ubicaciones cuando pierdas la conexión.'}</p>{!campo.disponible && <button disabled={!conectado || proteccion.ocupado} onClick={() => void habilitar()}>Habilitar este teléfono</button>}{!session && campo.online && <button disabled={proteccion.ocupado} onClick={() => { if (proteccion.puedeSalir()) campo.bloquear() }}>Iniciar sesión para sincronizar</button>}{!campo.online && <p role="status">Sin conexión · trabajando con la copia del {new Date(datos.meta.generado_en).toLocaleDateString('es-BO')}. El mapa base necesita internet; los límites y edificios siguen disponibles.</p>}</section>
          {(proteccion.sucio || proteccion.ocupado) && <p className="mensaje-borrador" role="status">{proteccion.ocupado ? 'Operación en curso. Espera a que termine antes de cambiar de sección.' : 'Hay cambios sin guardar. Guarda el formulario antes de cambiar de sección.'}</p>}
          <nav className="admin-secciones" aria-label="Secciones de administración">
            {([['gps', 'Ubicaciones GPS'], ['datos', 'Datos de carreras'], ['fotos', 'Fotos'], ['calidad', 'Control de calidad']] as const).map(([clave, nombre]) => <button key={clave} type="button" disabled={proteccion.ocupado} aria-pressed={vista === clave} onClick={() => { if (clave === vista || !proteccion.puedeSalir()) return; setVista(clave); setMensaje('') }}>{nombre}</button>)}
          </nav>
          {vista === 'gps' && <Suspense fallback={<p role="status">Cargando registro de ubicaciones…</p>}><RegistrarOficina key={recarga} datos={actuales} actualizado={actualizado} /></Suspense>}
          {vista !== 'gps' && !conectado && <p role="status">Esta sección necesita conexión y una sesión vigente. Puedes seguir registrando oficinas en Ubicaciones GPS.</p>}
          <fieldset className="secciones-online" disabled={!conectado}>
          {vista === 'datos' && <section aria-label="Datos de carreras"><h2>Información y contacto</h2><p>Para colocar coordenadas, utiliza la pestaña <strong>Ubicaciones GPS</strong>. Aquí puedes modificar responsables, horarios y otros datos.</p>
            <label>Qué quieres editar<select aria-label="Tabla" disabled={proteccion.ocupado} value={tabla} onChange={e => { if (!proteccion.puedeSalir()) return; setTabla(e.target.value as TablaEditable); setId('') }}><option value="unidad">Información de carreras</option><option value="ambiente">Detalles avanzados de oficinas</option></select></label>
            <label>Registro<select aria-label="Registro" disabled={proteccion.ocupado} value={id} onChange={e => { if (proteccion.puedeSalir()) setId(e.target.value) }}><option value="">Seleccionar…</option>{registros.map(l => <option key={l.id} value={l.id}>{l.codigo} · {l.nombre}</option>)}</select></label>
            {!registros.length && <p>No hay oficinas registradas. Abre Ubicaciones GPS para añadir la primera.</p>}
            {registro && <Editor key={`${tabla}:${id}:${revision}`} tabla={tabla} registro={registro} datos={actuales} actualizado={actualizado} />}
          </section>}
          {vista === 'fotos' && <Fotos key={recarga} datos={actuales} />}
          {vista === 'calidad' && <Calidad />}
          </fieldset>
        </>}
    {mensaje && <p className="mensaje-admin" role="status">{mensaje}</p>}
  </main>
}
