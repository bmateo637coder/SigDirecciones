import { useEffect, useRef, useState } from 'react'
import { Building2, Check, ExternalLink, Mail, MapPin, Route, X } from 'lucide-react'
import { esUrlSegura, listaTextos, texto, type Lugar } from './modelo'
import { urlFoto } from './datos'
import { Icono } from './Icono'

function Dato({ label, value }: { label: string; value: unknown }) {
  if (value === null || value === undefined || value === '') return null
  return <div className="dato"><dt>{label}</dt><dd>{String(value)}</dd></div>
}
function Imagen({ src, alt }: { src: string; alt: string }) {
  const [fallo, setFallo] = useState(false)
  return fallo ? <p className="foto-fallida">La foto no está disponible.</p> : <img src={src} alt={alt} loading="lazy" onError={() => setFallo(true)} />
}
export default function Ficha({ lugar, cerrar, reenfocar, comoLlegar, oficinas = [], verOficina }: { lugar: Lugar; cerrar: () => void; reenfocar: () => void; comoLlegar: () => void; oficinas?: Lugar[]; verOficina?: (lugar: Lugar) => void }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [lugar.id, lugar.capa])
  const verificado = typeof lugar.verificado_en === 'string' && Boolean(lugar.verificado_en)
  const fotos = [...(lugar.fotos || [])].sort((a, b) => Number(b.principal) - Number(a.principal) || a.id - b.id)
  const servicios = listaTextos(lugar.servicios)
  const correo = texto(lugar.correo)
  const office = lugar.capa === 'unidad'
  return <aside className="ficha" aria-label="Ficha del lugar" onKeyDown={e => { if (e.key === 'Escape') cerrar() }}>
    <div className="ficha-superior"><span className="eyebrow">Información del lugar</span><button className="icon-button" onClick={cerrar} aria-label="Cerrar ficha"><X size={20} /></button></div>
    <div className="ficha-icono" style={lugar.color ? { color: lugar.color } : undefined}>{lugar.capa === 'edificio' ? <Building2 size={26} /> : <Icono nombre={lugar.icono} size={26} />}</div>
    <span className="codigo">{lugar.codigo}</span>
    <h2 ref={title} tabIndex={-1}>{lugar.nombre || texto(lugar.tipo_nombre) || lugar.codigo}</h2>
    <p className="tipo-lugar">{texto(lugar.tipo_nombre) || (office ? 'Unidad académica' : lugar.capa === 'edificio' ? 'Edificio universitario' : lugar.tipo || 'Infraestructura universitaria')}</p>
    <div className={`estado ${verificado ? 'verificado' : ''}`}>{verificado ? <Check size={15} /> : <span className="punto" />}{office ? oficinas.length ? `${oficinas.length} oficinas con GPS` : 'Ubicación pendiente' : verificado ? `Verificado en campo · ${lugar.verificado_en}` : 'Sin verificar en campo'}</div>
    {office && (oficinas.length ? <div className="carrera-mapa">{oficinas.map(o => <button key={o.id} className="boton-principal" onClick={() => verOficina?.(o)}>Ver oficina en el mapa · {o.codigo}</button>)}</div>
      : <p className="nota-ficha">Ubicación de la oficina pendiente de levantamiento. Esta carrera no tiene un punto en el mapa.</p>)}
    <dl className="datos-ficha">
      <Dato label="Sede" value={lugar.sede_nombre || lugar.sede} />
      <Dato label="Unidad" value={lugar.unidad_nombre} />
      <Dato label="Responsable" value={lugar.responsable} />
      <Dato label="Cargo" value={lugar.cargo_responsable} />
      <Dato label="Edificio" value={lugar.edificio_nombre || lugar.edificio} />
      <Dato label="Piso" value={lugar.piso === 0 ? 'Planta baja' : lugar.piso} />
      <Dato label="Referencia" value={lugar.referencia} />
      <Dato label="Encargado" value={lugar.encargado} />
      <Dato label="Horario" value={lugar.horario} />
      <Dato label="Teléfono" value={lugar.telefono} />
      <Dato label="Dirección" value={lugar.direccion} />
      <Dato label="Municipio" value={lugar.municipio} />
      <Dato label="Pisos del edificio" value={lugar.pisos ?? (lugar.capa === 'edificio' ? 'Sin datos' : null)} />
      <Dato label="Ascensor" value={lugar.ascensor === true ? 'Sí' : lugar.ascensor === false ? 'No' : null} />
      <Dato label="Accesibilidad" value={lugar.accesible === true ? 'Sí' : lugar.accesible === false ? 'No' : ['via', 'punto_interes'].includes(lugar.capa) ? 'Sin datos' : null} />
      <Dato label="Longitud" value={lugar.longitud_m == null ? null : `${lugar.longitud_m} m`} />
      <Dato label="Superficie" value={lugar.superficie} />
      <Dato label="Área" value={lugar.area_m2 == null ? null : `${Number(lugar.area_m2).toLocaleString('es-BO')} m²`} />
    </dl>
    {correo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) && <a className="contacto" href={`mailto:${correo}`}><Mail size={17} />{correo}</a>}
    {esUrlSegura(lugar.web) && <a className="contacto" href={lugar.web} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} />Sitio de la unidad</a>}
    {texto(lugar.descripcion || lugar.nota) && <p className="descripcion">{texto(lugar.descripcion || lugar.nota)}</p>}
    {servicios.length > 0 && <div className="servicios"><h3>Servicios</h3><ul>{servicios.map(s => <li key={s}>{s}</li>)}</ul></div>}
    {fotos.length > 0 && <div className="fotos"><h3>Fotos del lugar</h3>{fotos.map(f => {
      const src = urlFoto(f.ruta)
      return src ? <figure key={f.id}><Imagen src={src} alt={f.descripcion || `Foto de ${f.tipo} de ${lugar.nombre || lugar.codigo}`} /><figcaption>{f.descripcion || f.tipo}{f.principal ? ' · Principal' : ''}</figcaption></figure> : null
    })}</div>}
    {!office && <button className="boton-principal" onClick={reenfocar}><MapPin size={18} />Centrar este lugar</button>}
    {!office && <button className="boton-secundario boton-como-llegar" onClick={comoLlegar}><Route size={18} />Cómo llegar</button>}
  </aside>
}
