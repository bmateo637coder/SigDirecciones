import { ArrowDownUp, LocateFixed, MapPin, MousePointer2, Route, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import Buscador from './Buscador'
import { usaRemoto } from './datos'
import { extremoResultado, lugarPunto, type Extremo } from './rutas'
import { Icono } from './Icono'
import type { Datos, Lugar } from './modelo'
import type { ControlRutas, LadoRuta } from './useRutas'

export default function PanelRutas({ datos, control, elegirMapa, ubicar, verPunto }: {
  datos: Datos; control: ControlRutas; elegirMapa: (lado: LadoRuta) => void
  ubicar: (e: Extremo) => void; verPunto: (lugar: Lugar) => void
}) {
  const { estado: s, editar, establecer, calcular, miUbicacion, limpiar } = control
  const resumen = useRef<HTMLElement>(null)
  useEffect(() => { if (s.resultado) resumen.current?.scrollIntoView({ block: 'start' }) }, [s.resultado])
  return <section className="panel-rutas" aria-label="Planificador de rutas">
    <div className="panel-intro"><span className="eyebrow">Recorridos por la universidad</span><h1>¿Cómo llegar?</h1><p>Elige dos puntos para recorrer la red disponible.</p></div>
    <p className="fuente-rutas">{usaRemoto(datos) ? 'Cálculo en Supabase · pgRouting' : 'Cálculo local sobre las vías validadas'}</p>
    {(['origen', 'destino'] as LadoRuta[]).map(lado => <div className="extremo-ruta" key={lado}>
      <div className="extremo-titulo"><span className={`letra-ruta ${lado}`}>{lado === 'origen' ? 'A' : 'B'}</span><h2>{lado === 'origen' ? 'Origen' : 'Destino'}</h2>{s[lado] && <button className="icon-button" aria-label={`Quitar ${lado}`} onClick={() => editar({ [lado]: null })}><X size={16} /></button>}</div>
      {s[lado] && <div className="extremo-elegido"><strong>{s[lado]!.nombre}</strong><small>{s[lado]!.lat.toFixed(6)}, {s[lado]!.lon.toFixed(6)}</small>{s[lado]!.nota && <p>{s[lado]!.nota}</p>}
        {s[lado]!.precision != null && <p className={s[lado]!.precision! > 25 ? 'precision-mala' : ''}>Precisión GPS: ±{Math.round(s[lado]!.precision!)} m{s[lado]!.precision! > 25 ? '. Precisión baja; revisa el punto antes de calcular.' : ''}</p>}</div>}
      <div className="opciones-extremo"><button className={s.eligiendo === lado ? 'activo' : ''} onClick={() => elegirMapa(lado)}><MousePointer2 size={16} />Elegir en mapa</button><button disabled={s.gps} onClick={() => miUbicacion(lado)}><LocateFixed size={16} />Mi ubicación</button></div>
      <Buscador datos={datos} id={`buscar-${lado}`} label={`Buscar ${lado}`} elegir={r => {
        const e = extremoResultado(datos, r)
        if (e) { establecer(lado, e); ubicar(e) }
        else editar({ [lado]: null, error: 'La carrera elegida no tiene un punto levantado. Busca un lugar con geometría.' })
      }} />
    </div>)}
    {s.gps && <p role="status" className="estado-ruta">Obteniendo ubicación…</p>}
    <button className="intercambiar" onClick={() => editar({ origen: s.destino, destino: s.origen, eligiendo: null })}><ArrowDownUp size={16} />Intercambiar origen y destino</button>
    <label className="control-capa"><input type="checkbox" checked={s.soloAccesible} onChange={e => editar({ soloAccesible: e.target.checked })} /><span>Solo accesible (sin gradas)</span></label>
    {s.soloAccesible && <p className="accesibilidad-nota">Solo se incluyen tramos con accesibilidad confirmada. Los datos vacíos se excluyen.</p>}
    <label className="radio-ruta" htmlFor="radio-ruta">Buscar servicios a menos de <span><input id="radio-ruta" type="number" min={0} max={1000} step={1} value={Number.isFinite(s.radio) ? s.radio : ''} onChange={e => editar({ radio: e.target.valueAsNumber })} /> m</span></label>
    <button className="boton-principal calcular-ruta" onClick={() => void calcular()} disabled={s.ocupado || s.gps}><Route size={18} />{s.ocupado ? 'Calculando…' : 'Calcular ruta'}</button>
    {(s.origen || s.destino || s.resultado) && <button className="texto-boton limpiar-ruta" onClick={limpiar}>Limpiar recorrido</button>}
    {s.error && <p className="error-ruta" role="alert">{s.error}</p>}
    {s.resultado && <section ref={resumen} className="resultado-ruta" aria-label="Ruta calculada"><h2>Recorrido disponible</h2><p className="sr-only" role="status">Ruta calculada: {s.resultado.longitud_m} metros.</p><div className="resumen-recorrido"><strong>{s.resultado.longitud_m.toLocaleString('es-BO')} m</strong><span>≈ {s.resultado.tiempo_segundos < 60 ? `${Math.round(s.resultado.tiempo_segundos)} s` : `${Math.round(s.resultado.tiempo_segundos / 60)} min`} a pie</span></div><p>Estimación a 1,2 m/s; no incluye esperas ni obstáculos.</p><div className="leyenda-recorrido"><span className="muestra-ruta" />Red de vías<span className="muestra-conector" />Conexión aproximada</div>
      <p className="nota-conexiones">{s.resultado.advertencias.nota} Conexiones: {s.resultado.advertencias.conexion_origen_m} m al origen y {s.resultado.advertencias.conexion_destino_m} m al destino.</p>
      <h3>Seguridad y atención cercanas</h3>{s.resultado.puntos_interes.length ? <ul className="puntos-ruta">{s.resultado.puntos_interes.map(p => <li key={`${p.capa}:${p.id}`}><button onClick={() => verPunto(lugarPunto(p))}><span style={{ color: p.color }}><Icono nombre={p.icono} /></span><span><strong>{p.nombre}</strong><small>{p.distancia_ruta_m} m del recorrido</small></span><MapPin size={16} /></button></li>)}</ul> : <p>No hay extintores, botiquines, salidas de emergencia ni centros médicos registrados en este radio. Esto no confirma que no existan.</p>}
    </section>}
    <p className="nota-rutas">La red está incompleta y no certifica accesos a edificios. Las oficinas sin coordenadas no pueden usarse como destino.</p>
  </section>
}
