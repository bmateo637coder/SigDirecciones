import { useEffect, useRef, useState } from 'react'
import { Building2, Check, ExternalLink, Mail, MapPin, Route, X } from 'lucide-react'
import { esUrlSegura, listaTextos, texto, type Lugar } from './modelo'
import { urlFoto } from './datos'
import { Icono } from './Icono'
import { etiquetaValor } from './consultas'
import { etiquetaReferencia } from './referencias'
import { metodoVerificacion } from './verificacion'

function Dato({ label, value }: { label: string; value: unknown }) {
  if (value === null || value === undefined || value === '') return null
  return <div className="dato"><dt>{label}</dt><dd>{String(value)}</dd></div>
}
function Imagen({ src, alt }: { src: string; alt: string }) {
  const [fallo, setFallo] = useState(false)
  return fallo ? <p className="foto-fallida">La foto no está disponible.</p> : <img src={src} alt={alt} loading="lazy" onError={() => setFallo(true)} />
}
export default function Ficha({ lugar, cerrar, reenfocar, comoLlegar, oficinas = [], referencias = [], verOficina }: { lugar: Lugar; cerrar: () => void; reenfocar: () => void; comoLlegar: () => void; oficinas?: Lugar[]; referencias?: Lugar[]; verOficina?: (lugar: Lugar) => void }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [lugar.id, lugar.capa])
  const metodo = metodoVerificacion(lugar)
  const cartografica = metodo === 'cartografia'
  const verificado = metodo !== 'pendiente'
  const fotos = [...(lugar.fotos || [])].sort((a, b) => Number(b.principal) - Number(a.principal) || a.id - b.id)
  const servicios = listaTextos(lugar.servicios)
  const correo = texto(lugar.correo)
  const office = lugar.capa === 'unidad'
  const aproximada = lugar.referencia_aproximada === true
  return <aside className="ficha" aria-label="Ficha del lugar" onKeyDown={e => { if (e.key === 'Escape') cerrar() }}>
    <div className="ficha-superior"><span className="eyebrow">Información del lugar</span><button className="icon-button" onClick={cerrar} aria-label="Cerrar ficha"><X size={20} /></button></div>
    <div className="ficha-icono" style={lugar.color ? { color: lugar.color } : undefined}>{lugar.capa === 'edificio' ? <Building2 size={26} /> : <Icono nombre={lugar.icono} size={26} />}</div>
    <span className="codigo">{lugar.codigo}</span>
    <h2 ref={title} tabIndex={-1}>{lugar.nombre || texto(lugar.tipo_nombre) || lugar.codigo}</h2>
    <p className="tipo-lugar">{texto(lugar.tipo_nombre) || (office ? 'Unidad académica' : lugar.capa === 'edificio' ? 'Edificio universitario' : lugar.tipo || 'Infraestructura universitaria')}</p>
    <div className={`estado ${verificado ? 'verificado' : ''}`}>{verificado ? <Check size={15} /> : <span className="punto" />}{cartografica ? 'Verificación cartográfica' : aproximada ? 'Ubicación pendiente de revisión cartográfica' : office ? oficinas.length ? `${oficinas.length} oficinas con GPS` : referencias.some(r => metodoVerificacion(r) === 'cartografia') ? 'Con verificación cartográfica' : 'Ubicación pendiente' : verificado ? `Verificado en campo · ${lugar.verificado_en}` : 'Sin verificar en campo'}</div>
    {cartografica && <p className="nota-ficha">Punto validado dentro del edificio y de la sede. La posición exacta del despacho no está comprobada en campo.</p>}
    {office && (oficinas.length ? <div className="carrera-mapa">{oficinas.map(o => <button key={o.id} className="boton-principal" onClick={() => verOficina?.(o)}>Ver oficina en el mapa · {o.codigo}</button>)}</div>
      : <p className="nota-ficha">{referencias.length ? 'Puedes consultar el punto del edificio en el mapa. La posición exacta del despacho aún no tiene comprobación de campo.' : 'Ubicación de la oficina pendiente de levantamiento. Esta carrera no tiene un punto en el mapa.'}</p>)}
    {office && referencias.map(r => <button key={r.codigo} className="boton-secundario" onClick={() => verOficina?.(r)}>{etiquetaReferencia(r)} · {String(r.sede)} · {String(r.edificio)}</button>)}
    {lugar.referencia_adicional_documentada === true && <p className="nota-ficha">Referencia de la fuente institucional. Se conserva también el GPS registrado en otra ubicación; la vigencia de ambas direcciones requiere contraste.</p>}
    {esUrlSegura(lugar.fuente_oficina) && <a className="contacto" href={lugar.fuente_oficina} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} />Fuente institucional de ubicación</a>}
    <dl className="datos-ficha">
      <Dato label="Sede" value={lugar.sede_nombre || lugar.sede} />
      <Dato label="Unidad" value={lugar.unidad_nombre} />
      <Dato label="Responsable" value={lugar.responsable} />
      <Dato label="Cargo" value={lugar.cargo_responsable} />
      <Dato label="Edificio" value={lugar.edificio_nombre || lugar.edificio} />
      <Dato label="Piso" value={lugar.piso === 0 ? 'Planta baja' : lugar.piso} />
      <Dato label="Referencia" value={cartografica ? `Punto interior de ${lugar.edificio_nombre || lugar.edificio}, en ${lugar.sede_nombre || lugar.sede}.` : lugar.referencia} />
      <Dato label="Encargado" value={lugar.encargado} />
      <Dato label="Horario" value={lugar.horario} />
      <Dato label="Teléfono" value={lugar.telefono} />
      <Dato label="Dirección" value={lugar.direccion} />
      <Dato label="Municipio" value={lugar.municipio} />
      <Dato label="Pisos del edificio" value={lugar.pisos ?? (lugar.capa === 'edificio' ? 'Sin datos' : null)} />
      <Dato label="Uso del edificio" value={lugar.uso == null ? null : etiquetaValor(lugar.uso)} />
      <Dato label="Ascensor" value={lugar.ascensor === true ? 'Sí' : lugar.ascensor === false ? 'No' : lugar.capa === 'edificio' ? 'Sin datos' : null} />
      <Dato label="Accesibilidad" value={lugar.accesible === true ? 'Sí' : lugar.accesible === false ? 'No' : ['via', 'punto_interes'].includes(lugar.capa) ? 'Sin datos' : null} />
      <Dato label="Longitud" value={lugar.longitud_m == null ? null : `${lugar.longitud_m} m`} />
      <Dato label="Superficie" value={lugar.superficie == null ? null : etiquetaValor(lugar.superficie)} />
      <Dato label="Techado" value={lugar.techado === true ? 'Sí' : lugar.techado === false ? 'No' : lugar.capa === 'via' ? 'Sin datos' : null} />
      <Dato label="Material" value={lugar.material == null ? null : etiquetaValor(lugar.material)} />
      <Dato label="Acceso" value={lugar.acceso == null ? null : etiquetaValor(lugar.acceso)} />
      <Dato label="Capacidad" value={lugar.capacidad} />
      <Dato label="Agente del extintor" value={lugar.extintor_agente} />
      <Dato label="Capacidad del extintor" value={lugar.extintor_kg == null ? null : `${lugar.extintor_kg} kg`} />
      <Dato label="Vencimiento del extintor" value={lugar.extintor_vence} />
      <Dato label="Área" value={lugar.area_m2 == null ? null : `${Number(lugar.area_m2).toLocaleString('es-BO')} m²`} />
    </dl>
    {correo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) && <a className="contacto" href={`mailto:${correo}`}><Mail size={17} />{correo}</a>}
    {esUrlSegura(lugar.web) && <a className="contacto" href={lugar.web} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} />Sitio de la unidad</a>}
    {texto(lugar.descripcion || lugar.nota) && <p className="descripcion">{texto(lugar.descripcion || lugar.nota)}</p>}
    {servicios.length > 0 && <div className="servicios"><h3>Servicios</h3><ul>{servicios.map(s => <li key={s}>{s}</li>)}</ul></div>}
    {fotos.length > 0 && <div className="fotos"><h3>Fotos del lugar</h3>{fotos.map(f => {
      const src = urlFoto(f.ruta)
      return src ? <figure key={`${f.id}:${src}`}><Imagen src={src} alt={f.descripcion || `Foto de ${f.tipo} de ${lugar.nombre || lugar.codigo}`} /><figcaption>{f.descripcion || f.tipo}{f.principal ? ' · Principal' : ''}</figcaption></figure> : null
    })}</div>}
    {!office && <button className="boton-principal" onClick={reenfocar}><MapPin size={18} />Centrar este lugar</button>}
    {!office && !aproximada && <button className="boton-secundario boton-como-llegar" onClick={comoLlegar}><Route size={18} />Cómo llegar</button>}
  </aside>
}
