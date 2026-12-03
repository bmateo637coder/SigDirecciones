import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Building2, ChevronDown, Layers3, Map, MapPin, PanelLeftClose, PanelLeftOpen, RefreshCw, Route, X } from 'lucide-react'
import { cargarDatos, cargarCopia, remoto, usaRemoto } from './datos'
import { capas, titulos, normalizar, type Capa, type Datos, type Elemento, type Lugar, type Resultado } from './modelo'
import { conCartografiaComplementaria, referenciasDisponibles } from './referencias'
import { Icono } from './Icono'
import Ficha from './Ficha'
import Buscador from './Buscador'
import { useRutas, type LadoRuta } from './useRutas'
import type { Mirada } from './PanelApuntar'
import Pwa from './Pwa'
import CampoOffline from './CampoOffline'
import { carrerasDirectorio, filtrarOficinas, filtroInicial } from './directorio'
import FiltrosOficinas from './FiltrosOficinas'
import { useSincronizacion } from './useSincronizacion'
import { reconciliarDatos } from './sincronizacion'
import ConsultaCapas from './ConsultaCapas'
import { claveLugar, consultaInicial, consultarCapas, visibleEnConsulta, type Consulta } from './consultas'
import { ContextoEdicion, useControlEdicion, useProteccionEdicion } from './edicion'

const Mapa = lazy(() => import('./Mapa'))
const Directorio = lazy(() => import('./PaginaDirectorio'))
const Rutas = lazy(() => import('./PanelRutas'))
const Apuntar = lazy(() => import('./PanelApuntar'))
const Admin = lazy(() => import('./PaginaAdmin'))
const iniciales = new Set<Capa>(capas)

function Contenido({ datos: datosBase, recargar, onDatos }: { datos: Datos; recargar: () => void; onDatos: (d: Datos) => void }) {
  const [capasComplementarias, setCapasComplementarias] = useState<Elemento[]>([])
  const datos = useMemo(() => conCartografiaComplementaria(datosBase, capasComplementarias), [datosBase, capasComplementarias])
  const proteccion = useProteccionEdicion()
  const conectado = usaRemoto(datos)
  const [vista, setVista] = useState<'mapa' | 'directorio' | 'admin'>(() => location.hash === '#campo' ? 'admin' : 'mapa')
  const [panelTipo, setPanelTipo] = useState<'explorar' | 'rutas' | 'apuntar'>('explorar')
  const [mirada, setMirada] = useState<Mirada | null>(null)
  const rutas = useRutas(datos)
  const limpiarRuta = rutas.limpiar
  const [sede, setSede] = useState('CU')
  const [visibles, setVisibles] = useState(iniciales)
  const [categoriasOcultas, setCategoriasOcultas] = useState(() => new Set<string>())
  const [referenciasDocs, setReferenciasDocs] = useState<Elemento[]>([])
  const [mostrarReferencias, setMostrarReferencias] = useState(true)
  const [errorReferencias, setErrorReferencias] = useState('')
  useEffect(() => {
    const cerrar = (e: PointerEvent | KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e instanceof KeyboardEvent && e.key !== 'Escape') return
      document.querySelectorAll<HTMLDetailsElement>('.opciones-aplicacion[open], .estado-datos[open]').forEach(d => {
        if (e instanceof KeyboardEvent || !d.contains(e.target as Node)) d.open = false
      })
    }
    document.addEventListener('pointerdown', cerrar)
    document.addEventListener('keydown', cerrar)
    return () => { document.removeEventListener('pointerdown', cerrar); document.removeEventListener('keydown', cerrar) }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    fetch(`${import.meta.env.BASE_URL}datos/referencias-modulos.json`, { signal: controller.signal }).then(async r => {
      if (!r.ok) throw new Error('Referencias no disponibles')
      const contenido = await r.json() as { features: Elemento[]; capas_complementarias?: Elemento[] }
      if (!Array.isArray(contenido.features)) throw new Error('Referencias no válidas')
      if (!controller.signal.aborted) {
        setReferenciasDocs(contenido.features)
        setCapasComplementarias(Array.isArray(contenido.capas_complementarias) ? contenido.capas_complementarias : [])
      }
    }).catch(() => { if (!controller.signal.aborted) setErrorReferencias('No se cargaron las referencias de módulos.') })
    return () => controller.abort()
  }, [])
  const referencias = useMemo(() => referenciasDisponibles(datos, referenciasDocs), [datos, referenciasDocs])
  const datosConsulta = useMemo(() => ({ ...datos, features: [...datos.features, ...referencias] }), [datos, referencias])
  const [seleccion, setSeleccionado] = useState<Lugar | null>(null)
  const seleccionado = seleccion ? (seleccion.capa === 'unidad' ? datos.unidades.find(u => u.id === seleccion.id)
    : [...datos.features, ...referencias].find(f => f.properties.capa === seleccion.capa && f.properties.id === seleccion.id)?.properties) || null : null
  const [filtroOficinas, setFiltroOficinas] = useState({ ...filtroInicial })
  const [consulta, setConsulta] = useState(consultaInicial)
  const resultadoConsulta = useMemo(() => consultarCapas(datosConsulta, sede, consulta), [datosConsulta, sede, consulta])
  const clavesConsulta = useMemo(() => new Set(resultadoConsulta.resultados.map(f => claveLugar(f.properties))), [resultadoConsulta])
  const [encuadreConsulta, setEncuadreConsulta] = useState<{ features: Elemento[] } | null>(null)
  const cambiarConsulta = (q: Consulta) => { setConsulta(q); setSeleccionado(null); setEncuadreConsulta(null) }
  const sincronizacion = useSincronizacion(datosBase, onDatos, vista === 'admin')
  const carreras = useMemo(() => carrerasDirectorio(datos, []), [datos])
  const oficinas = useMemo(() => filtrarOficinas(carreras, filtroOficinas.texto, filtroOficinas.facultad, { ...filtroOficinas, ubicacion: filtroOficinas.verificacion }), [carreras, filtroOficinas])
  const referenciasFiltradas = useMemo(() => !mostrarReferencias || filtroOficinas.verificacion === 'verificada' || filtroOficinas.pisoMin || filtroOficinas.pisoMax || filtroOficinas.contacto ? [] : referencias.filter(f => {
    const c = carreras.find(c => c.unidad.id === f.properties.unidad_id)
    const texto = normalizar([c?.unidad.codigo, c?.unidad.nombre, c?.unidad.responsable, c?.facultad?.codigo, c?.facultad?.nombre, f.properties.referencia].join(' '))
    return (!filtroOficinas.facultad || c?.facultad?.codigo === filtroOficinas.facultad) && (!filtroOficinas.edificio || String(f.properties.edificio_id) === filtroOficinas.edificio) && normalizar(filtroOficinas.texto.trim()).split(/\s+/).every(t => texto.includes(t))
  }), [referencias, mostrarReferencias, filtroOficinas, carreras])
  const oficinasOcultas = useMemo(() => {
    const permitidas = new Set(oficinas.map(f => f.properties.id))
    return new Set(carreras.flatMap(c => c.ambientes).filter(f => !permitidas.has(f.properties.id)).map(f => f.properties.id))
  }, [carreras, oficinas])
  const [enfocar, setEnfocar] = useState(0)
  const [panel, setPanel] = useState(false)
  const [anuncio, setAnuncio] = useState('')
  const panelButton = useRef<HTMLButtonElement>(null)
  const sedes = datos.features.filter(f => f.properties.capa === 'sede')
  const presentes = useMemo(() => datos.features.filter(f => f.properties.sede === sede), [datos, sede])
  const counts = useMemo(() => Object.fromEntries(capas.map(c => [c, presentes.filter(f => f.properties.capa === c).length])) as Record<Capa, number>, [presentes])
  const categoriasAmbiente = [...new Set(datos.leyenda.filter(l => l.capa === 'ambiente').map(l => l.categoria))]
  const categorias = useMemo(() => new Set(datos.leyenda.filter(l => l.capa === 'ambiente' && !categoriasOcultas.has(l.categoria)).map(l => l.categoria)), [datos.leyenda, categoriasOcultas])
  const mostradas = useMemo(() => presentes.filter(f => visibles.has(f.properties.capa as Capa) && visibleEnConsulta(f.properties, consulta, resultadoConsulta, clavesConsulta)
    && (f.properties.capa !== 'ambiente' || categorias.has(f.properties.categoria || 'sin_categoria') && !oficinasOcultas.has(f.properties.id))), [presentes, visibles, consulta, resultadoConsulta, clavesConsulta, categorias, oficinasOcultas])
  const catalogos = datos.leyenda.filter(l => mostradas.some(f => f.properties.capa === l.capa && f.properties.tipo === l.tipo))
  const oficinasDeSede = carreras.flatMap(c => c.ambientes).filter(f => f.properties.sede === sede)
  const oficinasMostradas = oficinas.filter(f => f.properties.sede === sede && categorias.has(f.properties.categoria || 'sin_categoria') && visibleEnConsulta(f.properties, consulta, resultadoConsulta, clavesConsulta))
  const referenciasMostradas = referenciasFiltradas.filter(f => f.properties.sede === sede && visibleEnConsulta(f.properties, consulta, resultadoConsulta, clavesConsulta))
  const mostrarResultados = () => {
    setVisibles(v => new Set([...v, ...resultadoConsulta.resultados.map(f => f.properties.capa as Capa)]))
    const categoriasResultado = new Set(resultadoConsulta.resultados.filter(f => f.properties.capa === 'ambiente').map(f => f.properties.categoria || 'sin_categoria'))
    setCategoriasOcultas(ocultas => new Set([...ocultas].filter(c => !categoriasResultado.has(c))))
    if (resultadoConsulta.resultados.some(f => f.properties.capa === 'ambiente' && oficinasOcultas.has(f.properties.id))) setFiltroOficinas({ ...filtroInicial })
    const referenciasResultado = resultadoConsulta.resultados.filter(f => f.properties.referencia_aproximada === true)
    if (referenciasResultado.length) {
      setMostrarReferencias(true)
      if (referenciasResultado.some(f => !referenciasFiltradas.some(r => r.properties.id === f.properties.id))) setFiltroOficinas({ ...filtroInicial })
    }
  }
  const seleccionar = useCallback((lugar: Lugar) => {
    if (!proteccion.puedeSalir()) return
    const actual = [...datos.features, ...referencias].find(f => f.properties.id === lugar.id && f.properties.capa === lugar.capa)?.properties || lugar
    setVista('mapa')
    setSeleccionado({ ...actual })
    if (actual.sede && actual.sede !== sede) { limpiarRuta(); setSede(actual.sede) }
    if (actual.capa !== 'unidad') setVisibles(previous => new Set([...previous, actual.capa as Capa]))
    if (actual.categoria && actual.capa === 'ambiente') setCategoriasOcultas(previous => { const next = new Set(previous); next.delete(actual.categoria!); return next })
    if (actual.capa === 'ambiente' && oficinasOcultas.has(actual.id)) setFiltroOficinas({ ...filtroInicial })
    if (actual.referencia_aproximada && (!mostrarReferencias || !referenciasFiltradas.some(f => f.properties.id === actual.id))) { setMostrarReferencias(true); setFiltroOficinas({ ...filtroInicial }) }
    if (actual.capa !== 'unidad' && !visibleEnConsulta(actual, consulta, resultadoConsulta, clavesConsulta)) { setConsulta(consultaInicial()); setEncuadreConsulta(null) }
    setPanel(false)
  }, [datos, referencias, referenciasFiltradas, mostrarReferencias, sede, limpiarRuta, oficinasOcultas, consulta, resultadoConsulta, clavesConsulta, proteccion])
  const elegir = (r: Resultado) => {
    const feature = datos.features.find(f => f.properties.capa === r.capa && f.properties.id === r.id)
    const unidad = datos.unidades.find(u => r.capa === 'unidad' && u.id === r.id)
    const lugar = feature?.properties || referencias.find(f => f.properties.unidad_id === unidad?.id)?.properties || unidad
    if (lugar) { seleccionar(lugar); setAnuncio(`Seleccionado: ${r.texto_resultado}`) }
    else setAnuncio('El resultado cambió desde la última carga. Actualiza los datos para abrir su ficha.')
  }
  const toggle = (capa: Capa) => setVisibles(previous => {
    const next = new Set(previous)
    if (next.has(capa)) next.delete(capa); else next.add(capa)
    return next
  })
  const abrirRutas = () => { if (!proteccion.puedeSalir()) return; setVista('mapa'); setPanelTipo('rutas'); setPanel(true); setSeleccionado(null) }
  const elegirMapa = (lado: LadoRuta) => { rutas.editar({ eligiendo: lado }); setSeleccionado(null); setPanel(false) }
  const comoLlegar = async () => {
    const feature = datos.features.find(f => f.properties.id === seleccionado?.id && f.properties.capa === seleccionado?.capa)
    if (!feature) return
    const { extremoLugar } = await import('./rutas')
    const punto = extremoLugar(feature)
    if (punto) { rutas.establecer('destino', punto); abrirRutas() }
  }
  return <div className="aplicacion">
    <header className="cabecera">
      <a className="marca" href="/" aria-label="Mapa UAGRM, inicio"><span className="marca-simbolo"><Map size={25} strokeWidth={1.6} /></span><span><strong>UAGRM<span className="marca-separador"> / </span><span className="marca-mapa">Mapa</span></strong><small>Direcciones de carrera · Grupo 10</small></span></a>
      <nav className="navegacion" aria-label="Secciones"><button disabled={proteccion.ocupado} aria-current={vista === 'mapa' && panelTipo === 'explorar' ? 'page' : undefined} onClick={() => { if (!proteccion.puedeSalir()) return; setVista('mapa'); setPanelTipo('explorar'); setPanel(false); if (rutas.estado.eligiendo) rutas.editar({ eligiendo: null }) }}><Map size={17} />Mapa</button><button disabled={proteccion.ocupado} aria-current={vista === 'directorio' ? 'page' : undefined} onClick={() => { if (!proteccion.puedeSalir()) return; setVista('directorio'); setPanelTipo('explorar'); setPanel(false); setSeleccionado(null); if (rutas.estado.eligiendo) rutas.editar({ eligiendo: null }) }}><BookOpen size={17} />Directorio</button><button disabled={proteccion.ocupado} aria-current={vista === 'mapa' && panelTipo === 'rutas' ? 'page' : undefined} onClick={abrirRutas}><Route size={17} />Rutas</button><button disabled={proteccion.ocupado} aria-current={vista === 'mapa' && panelTipo === 'apuntar' ? 'page' : undefined} onClick={() => { if (!proteccion.puedeSalir()) return; setVista('mapa'); setPanelTipo('apuntar'); setPanel(true); setSeleccionado(null); rutas.editar({ eligiendo: null }) }}>Apuntar</button><button disabled={proteccion.ocupado} aria-current={vista === 'admin' ? 'page' : undefined} onClick={() => { if (vista === 'admin' || !proteccion.puedeSalir()) return; setVista('admin'); setPanelTipo('explorar'); setPanel(false); setSeleccionado(null); rutas.editar({ eligiendo: null }) }}>Administrar</button></nav>
      <span className="cabecera-lugar"><MapPin size={15} />Santa Cruz, Bolivia</span>
      <span className="etiqueta-proyecto">Proyecto SIG <span>2026</span></span>
      <Pwa abrirCampo={() => { if (proteccion.puedeSalir()) { setVista('admin'); setPanel(false) } }} />
    {conectado && vista !== 'admin' && <details className="estado-datos" aria-label="Actualización de datos públicos"><summary>Datos{sincronizacion.error ? ' · aviso' : ''}</summary><div className="panel-opciones">
      <span role="status">{sincronizacion.error || (sincronizacion.ocupado ? 'Consultando cambios…' : `Actualización automática cada 30 s · Última consulta: ${new Date(sincronizacion.consultado).toLocaleTimeString('es-BO')}`)}</span>
      <button disabled={sincronizacion.ocupado} onClick={() => void sincronizacion.actualizar()}>Actualizar datos</button>
    </div></details>}
    </header>
    {remoto && datos.meta.origen.startsWith('Copia') && <p className="estado-pwa" role="status">{datos.meta.origen} · {new Date(datos.meta.generado_en).toLocaleString('es-BO')}. Capas sin actualizar; captura GPS en equipos habilitados. <button disabled={proteccion.ocupado} onClick={() => { if (proteccion.puedeSalir()) recargar() }}>Reconectar a Supabase</button></p>}
    {vista === 'admin' && <Suspense fallback={<main className="cargando">Cargando administración…</main>}><Admin datos={datosBase} onDatos={onDatos} /></Suspense>}
    {vista === 'directorio' && <Suspense fallback={<main className="cargando" role="status">Cargando directorio…</main>}><Directorio datos={datos} referenciasModulos={referencias} verMapa={seleccionar} /></Suspense>}
    <main className="espacio-mapa" id="contenido" hidden={vista !== 'mapa'}>
      <button ref={panelButton} className="boton-panel" onClick={() => { setPanel(!panel); setSeleccionado(null) }} aria-expanded={panel} aria-controls="panel-capas">
        {panel ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}{panelTipo === 'rutas' ? 'Planificar ruta' : panelTipo === 'apuntar' ? 'Apuntar con el celular' : 'Explorar mapa'}
      </button>
      <aside key={panelTipo} className={`panel-explorar ${panel ? 'abierto' : ''}`} id="panel-capas" aria-label={panelTipo === 'rutas' ? 'Planificar recorrido' : 'Explorar el mapa'}>
        {panelTipo === 'apuntar' && vista === 'mapa' ? <Suspense fallback={<p>Cargando sensores…</p>}><Apuntar datos={datos} ver={seleccionar} cambiar={setMirada} /></Suspense> : panelTipo === 'rutas' ? <Suspense fallback={<p role="status">Preparando rutas…</p>}><Rutas datos={datos} control={rutas} elegirMapa={elegirMapa} ubicar={e => { if (e.sede) setSede(e.sede) }} verPunto={seleccionar} /></Suspense> : <>
        <div className="panel-intro"><span className="eyebrow">Universidad Autónoma Gabriel René Moreno</span><h1>Encuentra tu lugar<br />en la UAGRM<span>.</span></h1><p>Explora las sedes y conoce sus espacios.</p></div>
        <Buscador datos={datos} elegir={elegir} ubicaciones={referencias.map(f => f.properties)} />
        <div className="selector-sede"><label htmlFor="sede">Sede universitaria</label><div className="select-wrap"><MapPin size={18} /><select id="sede" value={sede} onChange={e => { limpiarRuta(); setSede(e.target.value); setSeleccionado(null); setEncuadreConsulta(null); setAnuncio(`Sede seleccionada: ${e.target.selectedOptions[0].text}`) }}>{sedes.map(s => <option key={s.properties.codigo} value={s.properties.codigo}>{s.properties.nombre}</option>)}</select><ChevronDown size={17} /></div></div>
        <ConsultaCapas datos={datosConsulta} sede={sede} consulta={consulta} resultado={resultadoConsulta} cambiar={cambiarConsulta} ver={seleccionar}
          cantidadVisible={[...mostradas, ...(visibles.has('ambiente') ? referenciasMostradas : [])].filter(f => clavesConsulta.has(claveLugar(f.properties))).length} mostrar={mostrarResultados}
          encuadrar={() => { setSeleccionado(null); mostrarResultados(); setEncuadreConsulta({ features: resultadoConsulta.resultados }); setPanel(false) }} />
        <FiltrosOficinas filtro={filtroOficinas} cambiar={f => { setFiltroOficinas(f); setSeleccionado(null) }}
          edificios={datos.features.filter(f => f.properties.capa === 'edificio' && f.properties.sede === sede && [...oficinasDeSede, ...referencias].some(o => o.properties.edificio_id === f.properties.id)).map(f => f.properties).sort((a, b) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }))}
          facultades={datos.unidades.filter(u => u.tipo === 'facultad').sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))}
          cantidad={oficinasMostradas.length + referenciasMostradas.length} total={oficinasDeSede.length + referencias.filter(f => f.properties.sede === sede).length} capaActiva={visibles.has('ambiente')}
          activar={() => { setVisibles(v => new Set([...v, 'ambiente'])); setCategoriasOcultas(new Set()) }} directorio={() => { setVista('directorio'); setPanel(false); setSeleccionado(null) }} />
        <div className="separador" />
        <section className="capas"><div className="titulo-seccion"><h2><Layers3 size={18} />Capas del mapa</h2><button className="texto-boton" onClick={() => setVisibles(new Set(visibles.size ? [] : capas))}>{visibles.size ? 'Ocultar todas' : 'Mostrar todas'}</button></div>
          <p className="consulta-nota texto-suave">Cantidades registradas en esta sede. Los filtros pueden reducir los elementos visibles.</p>
          <label className="control-capa referencia-control"><input type="checkbox" checked={mostrarReferencias} onChange={e => setMostrarReferencias(e.target.checked)} /><span>Ubicaciones aproximadas de oficinas</span><span className="contador">{referencias.filter(f => f.properties.sede === sede).length}</span></label>
          {errorReferencias && <p role="alert">{errorReferencias}</p>}
          {capas.map(c => <label className="control-capa" key={c}><input type="checkbox" checked={visibles.has(c)} onChange={() => toggle(c)} /><span>{titulos[c]}</span><span className="contador">{counts[c]}</span></label>)}
          {counts.ambiente > 0 && <details className="categorias"><summary>Categorías de ambientes</summary>{categoriasAmbiente.map(c => <label className="control-capa" key={c}><input type="checkbox" checked={categorias.has(c)} onChange={() => setCategoriasOcultas(previous => { const n = new Set(previous); if (n.has(c)) n.delete(c); else n.add(c); return n })} /><span>{c.replaceAll('_', ' ')}</span></label>)}</details>}
        </section>
        <details className="leyenda" open><summary>Leyenda de esta sede</summary><div className="leyenda-items">
          {resultadoConsulta.activa && [...mostradas, ...referenciasMostradas].some(f => clavesConsulta.has(claveLugar(f.properties))) && <div className="leyenda-item"><span className="consulta-muestra" />Coincidencia de consulta</div>}
          {visibles.has('ambiente') && referenciasMostradas.length > 0 && <div className="leyenda-item"><span className="muestra-aproximada" />Oficina · ubicación aproximada</div>}
          {consulta.cruce && consulta.mostrarReferencias && resultadoConsulta.referencias.length > 0 && <div className="leyenda-item"><span className="muestra-referencia" />Referencia del cruce entre capas</div>}
          {mostradas.some(f => f.properties.capa === 'sede') && <div className="leyenda-item"><span className="muestra-sede" />Límite de sede</div>}
          {mostradas.some(f => f.properties.capa === 'edificio') && <div className="leyenda-item"><span className="muestra-edificio" />Edificio</div>}
          {catalogos.filter(l => visibles.has(l.capa) && (l.capa !== 'ambiente' || categorias.has(l.categoria))).map(l => <div key={`${l.capa}:${l.tipo}`} className="leyenda-item"><span style={{ color: l.color }}><Icono nombre={l.icono} size={16} /></span>{l.nombre}</div>)}
          {visibles.size === 0 && <p className="texto-suave">Activa una capa para ver su leyenda.</p>}
        </div></details>
        <div className="nota-levantamiento"><span className="nota-icono"><MapPin size={19} /></span><div><strong>Direcciones de carrera</strong><p>{new Set([...carreras.filter(c => c.ambientes.length > 0).map(c => c.unidad.id), ...referencias.map(f => Number(f.properties.unidad_id))]).size} de {carreras.length} carreras ubicadas. Selecciona una sede o busca una carrera para ver su oficina.</p></div></div>
        <div className="fuente-datos"><span><span className="punto" />{conectado ? 'Conectado a Supabase' : 'Vista local · datos validados'}</span>{!conectado && <button className="icon-button" onClick={recargar} aria-label="Actualizar copia local"><RefreshCw size={16} /></button>}</div>
        </>}
      </aside>
      <div className="mapa-espacio"><Suspense fallback={<div className="cargando" role="status">Preparando el mapa…</div>}><Mapa datos={datos} sede={sede} visibles={visibles} categorias={categorias} seleccionado={seleccionado} enfocar={enfocar} onSelect={seleccionar}
        consulta={consulta} resultadoConsulta={resultadoConsulta} clavesConsulta={clavesConsulta} encuadreConsulta={encuadreConsulta}
        referenciasOficinas={referenciasFiltradas} oficinasOcultas={oficinasOcultas} mirada={mirada} ruta={rutas.estado.resultado} origen={rutas.estado.origen} destino={rutas.estado.destino} eligiendo={rutas.estado.eligiendo} onElegirPunto={(lon, lat) => {
          const lado = rutas.estado.eligiendo
          if (lado) { rutas.establecer(lado, { lon, lat, nombre: `${lado === 'origen' ? 'Origen' : 'Destino'} elegido en el mapa`, sede }); setPanel(true); setAnuncio(`${lado} seleccionado en el mapa`) }
        }} /></Suspense>
        {rutas.estado.eligiendo && <div className="instruccion-mapa" role="status">Selecciona el {rutas.estado.eligiendo} con un clic en el mapa.<button className="icon-button" aria-label="Cancelar selección de punto" onClick={() => { rutas.editar({ eligiendo: null }); setPanel(true) }}><X size={18} /></button></div>}
        <button className="centrar-sede" onClick={() => { setSeleccionado(null); setEnfocar(n => n + 1); setAnuncio('Mapa centrado en la sede') }}><MapPin size={17} />Centrar sede</button>
        <div className="resumen-mapa"><span><Building2 size={17} /><strong>{mostradas.filter(f => f.properties.capa === 'edificio').length}</strong> edificios visibles</span><span><MapPin size={17} /><strong>{visibles.has('ambiente') ? oficinasMostradas.length + referenciasMostradas.length : 0}</strong> direcciones de carrera</span><span className="resumen-detalle">Selecciona un lugar para ver su ficha</span></div>
      </div>
      {seleccionado && <Ficha key={`${seleccionado.capa}:${seleccionado.id}`} lugar={seleccionado} cerrar={() => {
        setSeleccionado(null)
        if (window.matchMedia('(max-width: 760px)').matches) panelButton.current?.focus()
        else document.getElementById('buscar')?.focus()
      }} reenfocar={() => setEnfocar(n => n + 1)} comoLlegar={() => void comoLlegar()}
        referencias={seleccionado.capa === 'unidad' ? referencias.filter(f => f.properties.unidad_id === seleccionado.id).map(f => f.properties) : []}
        oficinas={carreras.find(c => c.unidad.id === seleccionado.id && seleccionado.capa === 'unidad')?.ambientes.map(a => a.properties)} verOficina={seleccionar} />}
      <p className="sr-only" role="status">{anuncio}</p>
    </main>
    <footer className="pie"><span>SIG UAGRM · INF442-SA</span><span>{conectado ? 'Oficinas, edificios y servicios universitarios' : 'Copia de lectura'}</span></footer>
  </div>
}

export default function App() {
  const proteccion = useControlEdicion()
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const actualizarDatos = useCallback((nuevos: Datos) => setDatos(prev => prev ? reconciliarDatos(prev, nuevos) : nuevos), [])
  useEffect(() => {
    const controller = new AbortController()
    const limite = setTimeout(() => {
      setError('La carga está tardando demasiado. Revisa la conexión y vuelve a intentar.' + (remoto ? ' También puedes abrir la copia pública de lectura.' : ''))
      controller.abort()
    }, 20000)
    const carga = !navigator.onLine && remoto ? cargarCopia() : cargarDatos(controller.signal)
    carga.then(data => {
      if (!controller.signal.aborted) {
        if (!data.features.some(f => f.properties.capa === 'sede' && f.properties.codigo === 'CU')) throw new Error('La base no contiene la sede CU. Carga las sedes antes de abrir el mapa.')
        setDatos(data)
      }
    }).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudieron cargar los datos.') }).finally(() => clearTimeout(limite))
    return () => { clearTimeout(limite); controller.abort() }
  }, [revision])
  const recargar = () => { setDatos(null); setError(''); setRevision(n => n + 1) }
  const abrirCopia = async () => { try { setDatos(await cargarCopia()); setError('') } catch (e) { setError(e instanceof Error ? e.message : 'No hay copia disponible.') } }
  if (error) return <main className="pantalla-estado"><MapPin size={42} /><h1>No pudimos abrir el mapa</h1><p role="alert">{error}</p><button className="boton-principal" onClick={recargar}>Volver a intentar</button>{remoto && <button className="boton-secundario" onClick={() => void abrirCopia()}>Abrir copia pública de lectura</button>}</main>
  if (!datos) return <main className="pantalla-estado" aria-busy="true"><div className="spinner" /><h1>Cargando el mapa de la UAGRM</h1><p>Preparando sedes y capas universitarias…</p></main>
  return <ContextoEdicion.Provider value={proteccion}><CampoOffline onDatos={actualizarDatos}><Contenido datos={datos} recargar={recargar} onDatos={actualizarDatos} /></CampoOffline></ContextoEdicion.Provider>
}
