import { useEffect, useRef, useState } from 'react'
import { Search, X, ChevronRight, Building2, MapPin } from 'lucide-react'
import { buscar } from './datos'
import { buscarCarreras, type Datos, type Lugar, type Resultado } from './modelo'

export default function Buscador({ datos, elegir, ubicaciones = [], incluirCarreras = false, id = 'buscar', label = '¿Dónde queda…?' }: { datos: Datos; elegir: (r: Resultado) => void; ubicaciones?: Lugar[]; incluirCarreras?: boolean; id?: string; label?: string }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Resultado[]>([])
  const [estado, setEstado] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [fallo, setFallo] = useState(false), [revision, setRevision] = useState(0)
  const [origen, setOrigen] = useState<{ datos: Datos; query: string } | null>(null)
  const seq = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const vigentes = origen?.datos === datos && origen.query === query ? results : []
  useEffect(() => {
    const requestId = ++seq.current
    if (!query.trim()) return
    const controller = new AbortController()
    let limite: ReturnType<typeof setTimeout> | undefined
    const timer = setTimeout(() => {
      setBusy(true)
      setEstado(''); setFallo(false)
      limite = setTimeout(() => {
        if (seq.current !== requestId || controller.signal.aborted) return
        controller.abort(); setBusy(false); setResults([]); setFallo(true)
        setEstado('La búsqueda tardó demasiado. Revisa tu conexión y vuelve a intentar.')
      }, 20000)
      buscar(datos, query, controller.signal).then(rows => {
        const resultados = incluirCarreras ? [...new Map([...rows, ...buscarCarreras(datos, query)].map(r => [`${r.capa}:${r.id}`, r])).values()].sort((a, b) => b.relevancia - a.relevancia).slice(0, 100) : rows
        if (seq.current === requestId && !controller.signal.aborted) { setOrigen({ datos, query }); setResults(resultados); setEstado(resultados.length ? '' : 'No se encontraron resultados. Prueba con el código o el nombre.') }
      }).catch(() => {
        if (!controller.signal.aborted && seq.current === requestId) { setResults([]); setFallo(true); setEstado('No se pudo completar la búsqueda. Vuelve a intentar.') }
      }).finally(() => { clearTimeout(limite); if (!controller.signal.aborted && seq.current === requestId) setBusy(false) })
    }, 300)
    return () => { controller.abort(); clearTimeout(timer); clearTimeout(limite) }
  }, [datos, query, revision, incluirCarreras])
  const seleccionar = (r: Resultado) => { elegir(r); setOpen(false) }
  const sedesResultado = (r: Resultado) => r.capa === 'unidad' ? [...new Set([r.sede, ...ubicaciones.filter(u => u.unidad_id === r.id).map(u => u.sede)].filter(Boolean))].join(' / ') || 'Ubicación pendiente' : r.sede || r.tipo
  return <div className="buscador">
    <label htmlFor={id}>{label}</label>
    <div className="campo-busqueda"><Search size={20} aria-hidden="true" /><input ref={input} id={id} type="search" autoComplete="off" maxLength={200}
      placeholder="Carrera, edificio o servicio" value={query} aria-controls={`${id}-resultados`} aria-expanded={open && Boolean(query.trim())}
      onFocus={() => setOpen(true)} onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
        if (e.key === 'ArrowDown' && open && !busy && vigentes.length) { e.preventDefault(); lista.current?.querySelector<HTMLButtonElement>('button.resultado')?.focus() }
        if (e.key === 'Enter') { e.preventDefault(); if (open && !busy && vigentes[0]) seleccionar(vigentes[0]) }
      }}
      onChange={e => { setQuery(e.target.value); setOpen(true); setResults([]); setEstado(''); setFallo(false); setBusy(Boolean(e.target.value.trim())) }} />
      {query && <button className="icon-button" aria-label="Limpiar búsqueda" onClick={() => { setQuery(''); setResults([]); setBusy(false); setEstado(''); setFallo(false); input.current?.focus() }}><X size={18} /></button>}
    </div>
    {open && query.trim() && <div ref={lista} className="resultados" id={`${id}-resultados`} aria-label="Resultados de búsqueda">
      <div role="status" className="busqueda-estado">{busy ? 'Buscando…' : estado || `${vigentes.length} resultados`}</div>
      {fallo && !busy && <button className="cerrar-resultados" onClick={() => { setEstado(''); setFallo(false); setBusy(true); setRevision(n => n + 1) }}>Reintentar búsqueda</button>}
      {!busy && vigentes.map((r, i) => <button key={`${r.capa}:${r.id}`} className="resultado" onClick={() => seleccionar(r)} onKeyDown={e => {
        if (e.key === 'Escape') { e.preventDefault(); input.current?.focus(); setOpen(false) }
        if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.preventDefault()
          const siguiente = i + (e.key === 'ArrowDown' ? 1 : -1)
          if (siguiente < 0) input.current?.focus()
          else lista.current?.querySelectorAll<HTMLButtonElement>('button.resultado')[Math.min(siguiente, vigentes.length - 1)]?.focus()
        }
      }}>
        <span className="resultado-icono">{r.capa === 'edificio' ? <Building2 size={19} /> : <MapPin size={19} />}</span>
        <span><strong>{r.texto_resultado}</strong><small>{r.codigo} · {sedesResultado(r)}</small></span><ChevronRight size={17} aria-hidden="true" />
      </button>)}
      <button className="cerrar-resultados" onClick={() => setOpen(false)}>Cerrar resultados</button>
    </div>}
  </div>
}
