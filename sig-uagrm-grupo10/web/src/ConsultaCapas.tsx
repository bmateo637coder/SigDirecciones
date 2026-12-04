import { useId, useState } from 'react'
import { Download, Filter, GitMerge, Plus, RotateCcw, Scan, X } from 'lucide-react'
import { capas, titulos, type Datos, type Lugar } from './modelo'
import { camposConsulta, consultaInicial, etiquetaValor, nuevaCondicion, operadores, opcionesCampo, resumenConsulta, seleccionMultiple, type CapaConsulta, type Consulta, type Grupo, type ResultadoConsulta } from './consultas'

function Condiciones({ datos, sede, capa, grupo, cambiar, nombre }: { datos: Datos; sede: string; capa: CapaConsulta; grupo: Grupo; cambiar: (g: Grupo) => void; nombre: string }) {
  const id = useId(), campos = camposConsulta(capa)
  return <fieldset className="consulta-condiciones"><legend>{nombre}</legend>
    {grupo.condiciones.length > 1 && <label>Combinar condiciones<select value={grupo.modo} onChange={e => cambiar({ ...grupo, modo: e.target.value as Grupo['modo'] })}>
      <option value="todas">Cumplir todas (Y)</option><option value="alguna">Cumplir al menos una (O)</option>
    </select></label>}
    {grupo.condiciones.map((c, i) => {
      const field = campos.find(f => f.id === c.campo)!, opciones = field.tipo === 'opcion' ? opcionesCampo(datos, sede, capa, c.campo, { ...grupo, condiciones: grupo.condiciones.filter((_, j) => j !== i) }) : []
      if (c.operador === 'uno_de') for (const valor of seleccionMultiple(c.valor)) {
        if (!opciones.some(o => o.valor === valor)) opciones.push({ valor, nombre: etiquetaValor(valor), cantidad: 0 })
      }
      const editar = (valores: Partial<typeof c>) => cambiar({ ...grupo, condiciones: grupo.condiciones.map((v, j) => j === i ? { ...v, ...valores } : v) })
      return <div className="consulta-regla" key={`${id}-${i}`}>
        <div className="consulta-regla-cabecera"><span>Condición {i + 1}</span><button aria-label={`Quitar condición ${i + 1} de ${nombre}`} onClick={() => cambiar({ ...grupo, condiciones: grupo.condiciones.filter((_, j) => j !== i) })}><X size={16} /></button></div>
        <div><label htmlFor={`${id}-campo-${i}`}>Campo {i + 1}</label><select id={`${id}-campo-${i}`} value={c.campo} onChange={e => { const f = campos.find(f => f.id === e.target.value)!; editar({ campo: f.id, operador: f.tipo === 'texto' ? 'contiene' : 'igual', valor: '' }) }}>{campos.map(f => <option value={f.id} key={f.id}>{f.nombre}</option>)}</select></div>
        <div className="consulta-par"><div><label htmlFor={`${id}-comparacion-${i}`}>Comparación {i + 1}</label><select id={`${id}-comparacion-${i}`} value={c.operador} onChange={e => editar({ operador: e.target.value as typeof c.operador, valor: e.target.value === 'uno_de' || c.operador === 'uno_de' ? '' : c.valor, hasta: '' })}>{operadores(field.tipo).map(o => <option key={o.valor} value={o.valor}>{o.nombre}</option>)}</select></div>
          {!['con', 'sin'].includes(c.operador) && <div><label htmlFor={`${id}-valor-${i}`}>{c.operador === 'entre' ? 'Desde' : 'Valor'} {i + 1}</label>{c.operador === 'uno_de' ? <select id={`${id}-valor-${i}`} multiple size={Math.min(6, Math.max(3, opciones.length))} value={seleccionMultiple(c.valor)} onChange={e => editar({ valor: JSON.stringify([...e.target.selectedOptions].map(o => o.value)) })}>{opciones.map(o => <option key={o.valor} value={o.valor}>{o.nombre} · {o.cantidad}</option>)}</select> : field.tipo === 'opcion' || field.tipo === 'booleano' ? <select id={`${id}-valor-${i}`} value={c.valor} onChange={e => editar({ valor: e.target.value })}>
            <option value="">Seleccionar…</option>
            {field.tipo === 'booleano' ? <><option value="true">Sí</option><option value="false">No</option></> : <>
              {c.valor && !opciones.some(o => o.valor === c.valor) && <option value={c.valor}>{etiquetaValor(c.valor)} · 0</option>}
              {opciones.map(o => <option key={o.valor} value={o.valor}>{o.nombre} · {o.cantidad}</option>)}
            </>}
          </select> : <input id={`${id}-valor-${i}`} type={field.tipo === 'numero' ? 'number' : field.tipo === 'fecha' ? 'date' : 'text'} step={field.tipo === 'numero' ? 'any' : undefined} maxLength={200} value={c.valor} onChange={e => editar({ valor: e.target.value })} />}</div>}
        </div>
        {c.operador === 'entre' && <label>Hasta {i + 1}<input type={field.tipo === 'fecha' ? 'date' : 'number'} step={field.tipo === 'numero' ? 'any' : undefined} value={c.hasta || ''} onChange={e => editar({ hasta: e.target.value })} /></label>}
      </div>
    })}
    <button className="consulta-agregar" disabled={grupo.condiciones.length >= 6} onClick={() => cambiar({ ...grupo, condiciones: [...grupo.condiciones, nuevaCondicion(capa)] })}><Plus size={15} />Añadir condición{grupo.condiciones.length >= 6 ? ' (máximo 6)' : ''}</button>
  </fieldset>
}

interface Props { datos: Datos; sede: string; consulta: Consulta; resultado: ResultadoConsulta; cambiar: (c: Consulta) => void; ver: (p: Lugar) => void; encuadrar: () => void; cantidadVisible: number; mostrar: () => void }
export default function ConsultaCapas({ datos, sede, consulta, resultado, cambiar, ver, encuadrar, cantidadVisible, mostrar }: Props) {
  const id = useId()
  const [cantidad, setCantidad] = useState(10)
  const cambiarConsulta = (q: Consulta) => { setCantidad(10); cambiar(q) }
  const cruce = consulta.cruce
  const vinculoEdificio = ['todas', 'edificio', 'ambiente', 'punto_interes'].includes(consulta.capa) && (!cruce || ['edificio', 'ambiente', 'punto_interes'].includes(cruce.capa))
  const ocultas = resultado.activa ? Math.max(0, resultado.resultados.length - cantidadVisible) : 0
  const exportar = () => {
    const contenido = { type: 'FeatureCollection', consulta: resumenConsulta(consulta), sede, consultado_en: datos.meta.generado_en, features: resultado.resultados }
    const url = URL.createObjectURL(new Blob([JSON.stringify(contenido, null, 2)], { type: 'application/geo+json' }))
    const a = document.createElement('a'); a.href = url; a.download = `consulta-UAGRM-${sede}.geojson`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const ejemplo = (tipo: 'pisos' | 'techadas' | 'entrada') => cambiarConsulta({ ...consultaInicial(), capa: tipo === 'pisos' ? 'edificio' : 'via',
    condiciones: tipo === 'pisos' ? [{ campo: 'pisos', operador: 'mayor', valor: '2' }] : tipo === 'techadas' ? [{ campo: 'techado', operador: 'igual', valor: 'true' }] : [],
    cruce: tipo === 'entrada' ? { capa: 'punto_interes', relacion: 'cerca', metros: '100', texto: '', condiciones: [{ campo: 'tipo', operador: 'igual', valor: 'ENTRADA' }], modo: 'todas' } : null,
  })
  return <section className="consulta-capas" aria-label="Consultar información de las capas">
    <div className="consulta-cabecera"><div className="titulo-seccion"><h2><Filter size={18} />Consulta de capas</h2>{resultado.activa && <button title="Restablecer consulta" aria-label="Limpiar consulta de capas" onClick={() => cambiarConsulta(consultaInicial())}><RotateCcw size={16} /></button>}</div>
      {resultado.activa && <p className="consulta-total" role="status"><strong>{resultado.resultados.length}</strong> de {resultado.total} elementos coinciden</p>}
    </div>
    <p>Busca por atributos y combina información de otras capas dentro de esta sede.</p>
    <div><label htmlFor={`${id}-resultados`}>Capa de resultados</label><select id={`${id}-resultados`} value={consulta.capa} onChange={e => cambiarConsulta({ ...consulta, capa: e.target.value as CapaConsulta, condiciones: [], cruce: consulta.cruce ? { ...consulta.cruce, relacion: 'cerca' } : null })}>
      <option value="todas">Todas las capas</option>{capas.map(c => <option key={c} value={c}>{titulos[c]}</option>)}
    </select></div>
    <label>Buscar en esta consulta<input type="search" placeholder="Nombre, código o información…" maxLength={200} value={consulta.texto} onChange={e => cambiarConsulta({ ...consulta, texto: e.target.value })} /></label>
    <Condiciones datos={datos} sede={sede} capa={consulta.capa} grupo={consulta} cambiar={g => cambiarConsulta({ ...consulta, ...g })} nombre="Atributos de los resultados" />
    <div className="consulta-cruce">
      <label className="consulta-check"><input type="checkbox" checked={!!cruce} onChange={e => cambiarConsulta({ ...consulta, cruce: e.target.checked ? { capa: consulta.capa === 'punto_interes' ? 'edificio' : 'punto_interes', relacion: 'cerca', metros: '100', texto: '', modo: 'todas', condiciones: [] } : null })} /><GitMerge size={17} />Cruzar con otra capa</label>
      {cruce && <div className="consulta-referencia">
        <label>Coincidencia entre capas<select value={cruce.coincidencia || 'alguna'} onChange={e => cambiarConsulta({ ...consulta, cruce: { ...cruce, coincidencia: e.target.value as typeof cruce.coincidencia } })}><option value="alguna">Relacionarse con al menos un elemento</option><option value="ninguna">No relacionarse con ningún elemento</option><option value="todas">Relacionarse con todos los elementos</option></select></label>
        <div><label htmlFor={`${id}-referencia`}>Capa de referencia</label><select id={`${id}-referencia`} value={cruce.capa} onChange={e => cambiarConsulta({ ...consulta, cruce: { ...cruce, capa: e.target.value as typeof cruce.capa, condiciones: [], relacion: 'cerca' } })}>{capas.map(c => <option value={c} key={c}>{titulos[c]}</option>)}</select></div>
        <label>Relación entre capas<select value={cruce.relacion} onChange={e => cambiarConsulta({ ...consulta, cruce: { ...cruce, relacion: e.target.value as typeof cruce.relacion } })}>
          <option value="cerca">A una distancia máxima de</option><option value="interseca">Intersecta o está dentro de</option>{vinculoEdificio && <option value="edificio">En el mismo edificio que</option>}
        </select></label>
        {cruce.relacion === 'cerca' && <><label>Distancia máxima (metros)<input type="number" min="0" max="1000" step="1" value={cruce.metros} onChange={e => cambiarConsulta({ ...consulta, cruce: { ...cruce, metros: e.target.value } })} /></label><p>Distancia geográfica aproximada hasta la geometría más cercana; no es una ruta a pie.</p></>}
        {cruce.relacion === 'edificio' && <p>Se usa el edificio vinculado en los datos. Un vínculo vacío no se deduce por cercanía.</p>}
        <label>Buscar en la capa de referencia<input type="search" maxLength={200} value={cruce.texto} onChange={e => cambiarConsulta({ ...consulta, cruce: { ...cruce, texto: e.target.value } })} /></label>
        <Condiciones datos={datos} sede={sede} capa={cruce.capa} grupo={cruce} cambiar={g => cambiarConsulta({ ...consulta, cruce: { ...cruce, ...g } })} nombre="Atributos de la capa de referencia" />
        <label className="consulta-check"><input type="checkbox" checked={!!consulta.mostrarReferencias} onChange={e => cambiarConsulta({ ...consulta, mostrarReferencias: e.target.checked })} />Dibujar referencias del cruce en el mapa</label>
        <p className="consulta-nota">{resultado.referencias.length} elementos de referencia cumplen sus condiciones en {sede}. Se consultan aunque su capa esté oculta. {cruce.coincidencia === 'ninguna' ? 'Se muestran elementos sin esa relación.' : cruce.coincidencia === 'todas' ? 'Deben relacionarse con todos; sin referencias no hay coincidencias.' : 'Cada resultado debe relacionarse con al menos uno.'}</p>
      </div>}
    </div>
    {resultado.activa ? <>
      <div className="consulta-resultados" aria-label="Resultados de la consulta">
        <p className="consulta-resumen">{resumenConsulta(consulta)}</p>
        {resultado.errores.length > 0 && <p role="alert">{resultado.errores.join(' ')}</p>}
        {!resultado.errores.length && resultado.resultados.length === 0 && <p>No hay coincidencias con los datos registrados. Prueba otras condiciones. Un dato sin registrar no confirma su ausencia en el lugar.</p>}
        <label className="consulta-check"><input type="checkbox" checked={consulta.solo} onChange={e => cambiarConsulta({ ...consulta, solo: e.target.checked })} />Mostrar solo resultados y límite de sede</label>
        <p>Los resultados se resaltan en azul. Las demás capas dan contexto; sus interruptores y los filtros de oficinas también afectan lo que ves.</p>
        {ocultas > 0 && <div className="consulta-ocultas"><p>{ocultas} coincidencias están ocultas por capas, categorías o filtros de oficinas. Puedes activar sus capas y categorías y limpiar los filtros de oficinas que las ocultan.</p><button className="consulta-agregar" onClick={mostrar}>Mostrar todas las coincidencias</button></div>}
        <div className="consulta-acciones"><button disabled={!resultado.resultados.length} onClick={encuadrar}><Scan size={16} />Encuadrar resultados</button><button disabled={!resultado.resultados.length || !!resultado.errores.length} onClick={exportar}><Download size={16} />GeoJSON</button></div>
        <details><summary>Ver lista de resultados ({resultado.resultados.length})</summary>
          <ul className="consulta-lista">{resultado.resultados.slice(0, cantidad).map(f => <li key={`${f.properties.capa}:${f.properties.id}`}><button onClick={() => ver(f.properties)}><strong>{f.properties.nombre || String(f.properties.tipo_nombre || f.properties.codigo)}</strong><span>{f.properties.codigo} · {titulos[f.properties.capa as keyof typeof titulos]}</span></button></li>)}</ul>
          {cantidad < resultado.resultados.length && <button className="consulta-agregar" onClick={() => setCantidad(n => n + 20)}>Ver 20 más</button>}
        </details>
      </div>
    </> : <div className="consulta-ejemplos"><span>Prueba una consulta</span><button onClick={() => ejemplo('pisos')}>Edificios de 2 o más pisos</button><button onClick={() => ejemplo('techadas')}>Vías con techo</button><button onClick={() => ejemplo('entrada')}>Vías a 100 m de entradas</button></div>}
    <p className="consulta-nota">Los filtros se aplican al cambiar. «Sin dato» significa que el atributo aún no está registrado.</p>
  </section>
}
