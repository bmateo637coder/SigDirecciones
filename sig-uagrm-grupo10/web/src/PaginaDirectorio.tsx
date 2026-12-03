import { useEffect, useMemo, useState } from 'react'
import { BookOpen, ChevronDown, Mail, MapPin, Search } from 'lucide-react'
import { ambientesVisibles, cargarReferencias, carrerasDirectorio, filtrarCarreras, type Ubicacion } from './directorio'
import { texto, type Datos, type Lugar, type Elemento } from './modelo'
import { etiquetaReferencia } from './referencias'

export default function PaginaDirectorio({ datos, verMapa, referenciasModulos = [] }: { datos: Datos; verMapa: (lugar: Lugar) => void; referenciasModulos?: Elemento[] }) {
  const [query, setQuery] = useState('')
  const [facultad, setFacultad] = useState('')
  const [sede, setSede] = useState(''), [ubicacion, setUbicacion] = useState(''), [contacto, setContacto] = useState('')
  const [referencias, setReferencias] = useState<Ubicacion[]>([])
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    cargarReferencias(controller.signal).then(rows => { if (!controller.signal.aborted) setReferencias(rows) })
      .catch(() => { if (!controller.signal.aborted) setError('No se cargaron las referencias textuales. Los datos de las carreras siguen disponibles.') })
      .finally(() => { if (!controller.signal.aborted) setCargando(false) })
    return () => controller.abort()
  }, [revision])
  const carreras = useMemo(() => carrerasDirectorio(datos, referencias), [datos, referencias])
  const carrerasConReferencia = useMemo(() => carreras.map(c => ({ ...c, ambientes: [...c.ambientes, ...referenciasModulos.filter(f => f.properties.unidad_id === c.unidad.id)] })), [carreras, referenciasModulos])
  const idsFiltradas = new Set(filtrarCarreras(carrerasConReferencia, query, facultad, { sede, ubicacion, contacto }).map(c => c.unidad.id))
  const filtradas = carreras.filter(c => idsFiltradas.has(c.unidad.id))
  const sedes = datos.features.filter(f => f.properties.capa === 'sede')
  const facultades = datos.unidades.filter(u => u.tipo === 'facultad').sort((a, b) => texto(a.nombre).localeCompare(texto(b.nombre), 'es'))
  return <main className="pagina-directorio" aria-label="Directorio de direcciones de carrera">
    <div className="directorio-encabezado"><span className="eyebrow">Grupo 10 · Direcciones de carrera</span><h1>Tu carrera, más cerca.</h1><p>Consulta responsables y referencias de ubicación de las {carreras.length} carreras de la UAGRM.</p><div className="directorio-cifras"><span><BookOpen size={18} />{facultades.length} facultades</span><span>{carreras.length} carreras</span><span>{carrerasConReferencia.filter(c => c.ambientes.length > 0).length} carreras ubicadas</span></div></div>
    <div className="directorio-filtros"><div><label htmlFor="buscar-directorio">Carrera o director(a)</label><div className="campo-busqueda"><Search size={19} /><input id="buscar-directorio" type="search" placeholder="Nombre, responsable, referencia, teléfono…" value={query} onChange={e => setQuery(e.target.value)} /></div></div><div><label htmlFor="facultad">Facultad</label><div className="select-wrap"><select id="facultad" value={facultad} onChange={e => setFacultad(e.target.value)}><option value="">Todas las facultades</option>{facultades.map(f => <option key={f.id} value={f.codigo}>{f.nombre} ({f.codigo})</option>)}</select><ChevronDown size={17} /></div></div><div><label htmlFor="sede-directorio">Sede</label><select id="sede-directorio" value={sede} onChange={e => { setSede(e.target.value); if (e.target.value && ubicacion === 'sin') setUbicacion('con') }}><option value="">Todas las sedes y sin ubicación</option>{sedes.map(s => <option key={s.properties.codigo} value={s.properties.codigo}>{s.properties.nombre}</option>)}</select></div><div><label htmlFor="gps-directorio">Estado de ubicación</label><select id="gps-directorio" value={ubicacion} onChange={e => { setUbicacion(e.target.value); if (e.target.value === 'sin') setSede('') }}><option value="">Todas las ubicaciones</option><option value="con">Con ubicación</option><option value="sin">Sin ubicación</option><option value="validada">Con verificación de campo o cartográfica</option><option value="verificada">Verificada en campo</option><option value="cartografica">Con verificación cartográfica</option><option value="pendiente">Sin ninguna verificación</option></select></div><div><label htmlFor="contacto-directorio">Contacto disponible</label><select id="contacto-directorio" value={contacto} onChange={e => setContacto(e.target.value)}><option value="">Todos</option><option value="correo">Con correo electrónico</option></select></div><button className="boton-secundario" onClick={() => { setQuery(''); setFacultad(''); setSede(''); setUbicacion(''); setContacto('') }}>Limpiar filtros</button></div>
    <p className="directorio-nota">Busca una carrera o filtra por facultad y sede para ver su oficina en el mapa. La ficha distingue verificación en campo y verificación cartográfica del punto dentro del edificio y de la sede.</p>
    {cargando && <p role="status">Cargando referencias de ubicación…</p>}
    {error && <div className="aviso-directorio" role="alert">{error}<button className="texto-boton" onClick={() => { setError(''); setCargando(true); setRevision(r => r + 1) }}>Reintentar referencias</button></div>}
    <p className="directorio-resultados" role="status">{filtradas.length} de {carreras.length} carreras</p>
    {filtradas.length === 0 && <p className="sin-resultados">No hay carreras que coincidan con estos filtros.</p>}
    <div className="lista-carreras">{filtradas.map(c => <article className="tarjeta-carrera" key={c.unidad.codigo} aria-label={`${c.unidad.codigo} ${c.unidad.nombre}`}>
      <div className="carrera-facultad">{c.facultad?.nombre || 'Facultad por confirmar'} <span>{c.facultad?.codigo}</span></div>
      <h2>{c.unidad.nombre}</h2><span className="codigo">{c.unidad.codigo}</span>
      <dl><div><dt>Director(a) / responsable</dt><dd>{texto(c.unidad.responsable) || 'Sin responsable registrado'}</dd></div><div><dt>Cargo</dt><dd>{texto(c.unidad.cargo_responsable) || 'Sin cargo registrado'}</dd></div><div><dt>Referencia documental</dt><dd><MapPin size={15} />{c.referencia?.ubicacion || 'Sin referencia disponible'}</dd></div></dl>
      {c.referencia?.pendiente && <p className="pendiente-directorio">Dato marcado como pendiente en la fuente</p>}
      {texto(c.unidad.correo) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto(c.unidad.correo)) && <a className="contacto" href={`mailto:${c.unidad.correo}`}><Mail size={16} />{texto(c.unidad.correo)}</a>}
      {c.ambientes.length ? <div className="carrera-mapa">{ambientesVisibles(c, { sede, ubicacion }).map(a => <button className="boton-principal" key={a.properties.codigo} onClick={() => verMapa(a.properties)}><MapPin size={17} />Ver en el mapa · {a.properties.codigo}</button>)}</div> : !referenciasModulos.some(f => f.properties.unidad_id === c.unidad.id) && <p className="carrera-sin-punto">Ubicación de oficina pendiente de levantamiento</p>}
      {!c.ambientes.length && referenciasModulos.filter(f => f.properties.unidad_id === c.unidad.id).map(f => <button key={f.properties.codigo} className="boton-secundario" onClick={() => verMapa(f.properties)}>{etiquetaReferencia(f.properties)} · {String(f.properties.edificio)}</button>)}
    </article>)}</div>
  </main>
}
