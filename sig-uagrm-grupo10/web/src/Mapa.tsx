import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, GeoJSON, ScaleControl, ZoomControl, useMap, useMapEvents, CircleMarker, Tooltip, Polyline, Circle } from 'react-leaflet'
import L from 'leaflet'
import type { Layer, Path, PathOptions } from 'leaflet'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import { LocateFixed } from 'lucide-react'
import type { Datos, Elemento, Lugar, Capa } from './modelo'
import type { Extremo, RutaCalculada } from './rutas'
import { cono } from './apuntar'
import type { Mirada } from './PanelApuntar'
import type { LadoRuta } from './useRutas'
import { claveLugar, visibleEnConsulta, type Consulta, type ResultadoConsulta } from './consultas'
import { esOficinaCarrera } from './directorio'
import { metodoVerificacion } from './verificacion'

interface Props {
  mirada?: Mirada | null;
  datos: Datos; sede: string; visibles: Set<Capa>; categorias: Set<string>
  oficinasOcultas: ReadonlySet<number>
  referenciasOficinas: Elemento[]
  consulta: Consulta; resultadoConsulta: ResultadoConsulta; clavesConsulta: ReadonlySet<string>
  encuadreConsulta: { features: Elemento[] } | null
  seleccionado: Lugar | null; enfocar: number; onSelect: (lugar: Lugar) => void
  ruta?: RutaCalculada | null; origen?: Extremo | null; destino?: Extremo | null
  eligiendo?: LadoRuta | null; onElegirPunto?: (lon: number, lat: number) => void
}

function ContadorPuntos({ features, datos }: { features: Elemento[]; datos: Datos }) {
  const map = useMap()
  const [limites, setLimites] = useState(() => map.getBounds())
  useMapEvents({ moveend: () => setLimites(map.getBounds()), zoomend: () => setLimites(map.getBounds()) })
  const puntos = features.flatMap(f => f.geometry.type === 'Point' ? [{ f, p: f.geometry.coordinates }] : f.geometry.type === 'MultiPoint' ? f.geometry.coordinates.map(p => ({ f, p })) : [])
  const visibles = puntos.filter(({ p }) => limites.contains([p[1], p[0]]))
  const oficinas = visibles.filter(({ f }) => esOficinaCarrera(datos, f)).length
  const aproximadas = visibles.filter(({ f }) => f.properties.referencia_aproximada === true).length
  return <div className="contador-puntos" role="status" aria-label="Puntos en el mapa"><strong>{visibles.length}<span> {visibles.length === 1 ? 'punto' : 'puntos'} en vista</span></strong><small>{oficinas + aproximadas} {oficinas + aproximadas === 1 ? 'ubicación de carrera' : 'ubicaciones de carrera'}</small><small>{puntos.length} {puntos.length === 1 ? 'punto' : 'puntos'} en las capas activas</small></div>
}

function EncuadrarConsulta({ encuadre }: { encuadre: Props['encuadreConsulta'] }) {
  const map = useMap()
  useEffect(() => {
    if (!encuadre?.features.length) return
    const collection: FeatureCollection<Geometry, Lugar> = { type: 'FeatureCollection', features: encuadre.features }
    const bounds = L.geoJSON(collection).getBounds()
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [45, 45], maxZoom: 19, animate: false })
  }, [map, encuadre])
  return null
}

function ElegirPunto({ activo, elegir }: { activo?: LadoRuta | null; elegir?: Props['onElegirPunto'] }) {
  useMapEvents({ click: e => { if (activo) elegir?.(e.latlng.lng, e.latlng.lat) } })
  return null
}

function Recorrido({ ruta, origen, destino }: Pick<Props, 'ruta' | 'origen' | 'destino'>) {
  const map = useMap()
  useEffect(() => {
    if (ruta) map.fitBounds(L.geoJSON(ruta.geojson).getBounds(), { padding: [65, 65], maxZoom: 19, animate: false })
  }, [map, ruta])
  const coordinates = ruta?.geojson.coordinates || []
  const o = ruta && ruta.advertencias.conexion_origen_m > 0 ? 1 : 0
  const d = ruta && ruta.advertencias.conexion_destino_m > 0 ? 1 : 0
  const red = coordinates.slice(o, coordinates.length - d)
  return <>
    {red.length > 1 && <Polyline positions={red.map(p => [p[1], p[0]])} pathOptions={{ className: 'linea-ruta', weight: 6 }} interactive={false} />}
    {o > 0 && <Polyline positions={coordinates.slice(0, 2).map(p => [p[1], p[0]])} pathOptions={{ className: 'conexion-ruta', weight: 4, dashArray: '6 7' }} interactive={false} />}
    {d > 0 && <Polyline positions={coordinates.slice(-2).map(p => [p[1], p[0]])} pathOptions={{ className: 'conexion-ruta', weight: 4, dashArray: '6 7' }} interactive={false} />}
    {([['A', origen], ['B', destino]] as const).map(([label, e]) => e ? <CircleMarker key={label} center={[e.lat, e.lon]} radius={9} pathOptions={{ className: `marcador-ruta ${label}`, fillOpacity: 1, weight: 3 }}>
      <Tooltip permanent direction="top">{label} · {e.nombre}</Tooltip>
    </CircleMarker> : null)}
    {ruta?.puntos_interes.map(p => <CircleMarker key={`${p.capa}:${p.id}`} center={[p.geojson.coordinates[1], p.geojson.coordinates[0]]} radius={10} pathOptions={{ color: p.color, fillOpacity: 0.3, weight: 3 }}>
      <Tooltip>{p.nombre} · {p.distancia_ruta_m} m del recorrido</Tooltip>
    </CircleMarker>)}
  </>
}

function Encuadre({ polygon, seleccionado, selected, enfocar }: { polygon?: Elemento; seleccionado: Lugar | null; selected?: Elemento; enfocar: number }) {
  const map = useMap()
  const geometriaSede = polygon?.geometry, geometriaSeleccion = seleccionado ? selected?.geometry : undefined
  useEffect(() => {
    if (!geometriaSede) return
    const bounds = L.geoJSON(geometriaSede).getBounds()
    if (!bounds.isValid()) return
    // Restringe la navegación al entorno de la sede elegida; los datos siguen sus polígonos reales.
    map.setMaxBounds(bounds.pad(0.65))
    map.fitBounds(bounds, { padding: [28, 28], maxZoom: 18, animate: false })
  }, [map, geometriaSede, enfocar])
  useEffect(() => {
    if (!geometriaSeleccion) return
    const bounds = L.geoJSON(geometriaSeleccion).getBounds()
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [60, 60], maxZoom: 19, animate: false })
  }, [map, geometriaSeleccion, enfocar])
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: true, animate: false }))
    observer.observe(map.getContainer())
    return () => observer.disconnect()
  }, [map])
  return null
}

function estilo(feature?: Feature<Geometry, Lugar>): PathOptions {
  const p = feature?.properties
  if (p?.capa === 'sede') return { className: 'poligono-sede', weight: 2, dashArray: '7 6', fillOpacity: 0.025 }
  if (p?.capa === 'edificio') return { className: 'poligono-edificio', weight: 1.3, fillOpacity: 0.42 }
  if (feature?.geometry.type === 'Point') return { color: p?.color || 'currentColor', weight: 3, fillOpacity: .9 }
  return { color: p?.color || 'currentColor', weight: p?.capa === 'via' ? 3 : 1.5, fillOpacity: 0.26 }
}

export default function Mapa({ datos, sede, visibles, categorias, oficinasOcultas, referenciasOficinas, consulta, resultadoConsulta, clavesConsulta, encuadreConsulta, seleccionado, enfocar, onSelect, ruta, origen, destino, eligiendo, onElegirPunto, mirada }: Props) {
  const [tilesFallidos, setTilesFallidos] = useState(false)
  const [tilesCargados, setTilesCargados] = useState(false)
  const [tilesLentos, setTilesLentos] = useState(false)
  useEffect(() => {
    if (tilesCargados) return
    const timer = setTimeout(() => setTilesLentos(true), 8000)
    return () => clearTimeout(timer)
  }, [tilesCargados])
  const polygon = datos.features.find(f => f.properties.capa === 'sede' && f.properties.codigo === sede)
  const selected = seleccionado ? [...datos.features, ...referenciasOficinas].find(f => f.properties.capa === seleccionado.capa && f.properties.id === seleccionado.id) : undefined
  const collection = useMemo(() => ({ type: 'FeatureCollection' as const, features: datos.features.filter(f => {
    const p = f.properties
    return p.sede === sede && visibles.has(p.capa as Capa) && visibleEnConsulta(p, consulta, resultadoConsulta, clavesConsulta) && (p.capa !== 'ambiente' || categorias.has(p.categoria || 'sin_categoria') && !oficinasOcultas.has(p.id))
  }) }), [datos, sede, visibles, categorias, oficinasOcultas, consulta, resultadoConsulta, clavesConsulta])
  const aproximadas = referenciasOficinas.filter(f => f.properties.sede === sede && visibles.has('ambiente') && categorias.has(f.properties.categoria || 'sin_categoria') && visibleEnConsulta(f.properties, consulta, resultadoConsulta, clavesConsulta))
  const referenciasCruce = consulta.cruce && consulta.mostrarReferencias ? resultadoConsulta.referencias : []
  const puntosContados = [...new Map([...collection.features, ...aproximadas, ...referenciasCruce].map(f => [claveLugar(f.properties), f])).values()]
  // React Leaflet no vuelve a cargar data en GeoJSON. La key debe incluir también
  // cambios reales de geometría/atributos, no solo cambios de filtros.
  const contenido = useMemo(() => JSON.stringify(collection), [collection])
  const key = `${eligiendo || ''}:${resultadoConsulta.activa}:${[...clavesConsulta].join(',')}:${contenido}`
  const esResultado = (p: Lugar) => resultadoConsulta.activa && clavesConsulta.has(claveLugar(p))
  const estiloFeature = (f?: Feature<Geometry, Lugar>) => ({ ...estilo(f), ...(f && esResultado(f.properties) ? { color: '#1264b8', weight: 4 } : {}) })
  const marcador = (f: Feature<Geometry, Lugar>, ll: L.LatLng) => L.circleMarker(ll, {
    radius: esResultado(f.properties) ? 9 : 7,
    className: [esResultado(f.properties) ? 'resultado-consulta' : '', esOficinaCarrera(datos, f) || f.properties.referencia_aproximada === true ? 'oficina-carrera' : '', f.properties.referencia_aproximada === true ? 'referencia-aproximada' : ''].filter(Boolean).join(' '),
    color: esResultado(f.properties) ? '#1264b8' : f.properties.color || 'currentColor', fillOpacity: .9, weight: 3,
  })
  const enlace = (feature: Feature<Geometry, Lugar>, layer: Layer) => {
    const p = feature.properties
    const label = document.createElement('span')
    label.textContent = `${metodoVerificacion(p) === 'cartografia' ? 'Verificación cartográfica · ' : p.referencia_aproximada ? 'Pendiente de revisión cartográfica · ' : ''}${p.nombre || p.tipo_nombre || p.codigo} · ${p.codigo}`
    layer.bindTooltip(label, { sticky: true, direction: 'top' })
    layer.on('click', event => {
      if (eligiendo) {
        onElegirPunto?.(event.latlng.lng, event.latlng.lat)
        if (event.originalEvent) L.DomEvent.stopPropagation(event.originalEvent)
      } else onSelect(p)
    })
    layer.on('add', () => {
      const element = (layer as Path).getElement?.()
      if (element) {
        element.setAttribute('tabindex', '0')
        element.setAttribute('role', 'button')
        element.setAttribute('aria-label', `Ver ficha de ${label.textContent}`)
        element.addEventListener('keydown', (event: Event) => {
          const e = event as KeyboardEvent
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(p) }
        })
      }
    })
  }
  return <section className={`mapa-panel ${eligiendo ? 'seleccionando' : ''}`} aria-label={`Mapa de ${polygon?.properties.nombre || sede}`}>
    <MapContainer className="mapa" center={polygon ? L.geoJSON(polygon).getBounds().getCenter() : undefined} zoom={16} minZoom={15} maxZoom={20}
      maxBoundsViscosity={1} zoomControl={false} preferCanvas={false}>
      <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxNativeZoom={19} maxZoom={20}
        attribution={`&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">colaboradores de OpenStreetMap</a>${polygon?.properties.capa_complementaria ? ' · Referencias de edificios: OSM / Esri World Imagery' : ''}`}
        eventHandlers={{ tileerror: () => setTilesFallidos(true), loading: () => { setTilesLentos(false); setTilesCargados(false) }, load: () => setTilesCargados(true) }} />
      <GeoJSON key={key} data={collection} style={f => ({ ...estiloFeature(f), ...(f && esResultado(f.properties) ? { className: 'resultado-consulta' } : {}) })} onEachFeature={enlace}
        pointToLayer={marcador} />
      <GeoJSON key={`aproximadas:${resultadoConsulta.activa}:${[...clavesConsulta].join(',')}:${JSON.stringify(aproximadas)}`} data={{ type: 'FeatureCollection', features: aproximadas } as FeatureCollection<Geometry, Lugar>} style={estiloFeature} onEachFeature={enlace} pointToLayer={marcador} />
      <GeoJSON key={`referencias:${JSON.stringify(referenciasCruce)}`} data={{ type: 'FeatureCollection', features: referenciasCruce } as FeatureCollection<Geometry, Lugar>} interactive={false} style={{ className: 'referencia-cruce', color: '#a45b18', dashArray: '6 5', weight: 3, fillOpacity: .08 }} pointToLayer={(_, ll) => L.circleMarker(ll, { interactive: false, radius: 11, className: 'referencia-cruce', color: '#a45b18', fillOpacity: .15, weight: 3 })} />
      {selected && [...collection.features, ...aproximadas].includes(selected) && <GeoJSON key={`seleccion:${JSON.stringify(selected)}`} data={selected}
        interactive={false} style={{ className: 'elemento-seleccionado', weight: 4, fillOpacity: 0.15 }}
        pointToLayer={(_, ll) => L.circleMarker(ll, { className: 'elemento-seleccionado', radius: 13, weight: 4, fillOpacity: 0.12 })} />}
      {/* Suscribir el contador antes del primer encuadre evita perder sus eventos al volver del directorio. */}
      <ContadorPuntos features={puntosContados} datos={datos} />
      <Encuadre polygon={polygon} seleccionado={seleccionado} selected={selected} enfocar={enfocar} />
      <EncuadrarConsulta encuadre={encuadreConsulta} />
      <ElegirPunto activo={eligiendo} elegir={onElegirPunto} />
      {mirada && <>
        <Circle center={[mirada.posicion.lat, mirada.posicion.lon]} radius={mirada.posicion.precision} pathOptions={{ className: 'precision-gps', weight: 1, fillOpacity: .08 }} interactive={false} />
        <CircleMarker center={[mirada.posicion.lat, mirada.posicion.lon]} radius={7} pathOptions={{ className: 'posicion-gps', fillOpacity: 1 }}><Tooltip>Mi ubicación ±{Math.round(mirada.posicion.precision)} m</Tooltip></CircleMarker>
        {mirada.rumbo !== null && <GeoJSON key={`${mirada.posicion.lon}:${mirada.posicion.lat}:${mirada.rumbo}`} data={cono(mirada.posicion, mirada.rumbo)} interactive={false} style={{ className: 'cono-vision', weight: 2, fillOpacity: .2 }} />}
      </>}
      <Recorrido ruta={ruta} origen={origen} destino={destino} />
      <ZoomControl position="bottomright" zoomInTitle="Acercar" zoomOutTitle="Alejar" />
      <ScaleControl position="bottomleft" imperial={false} />
    </MapContainer>
    {(tilesFallidos || tilesLentos && !tilesCargados) && <p className="mapa-aviso" role="status">{tilesFallidos ? 'Algunas imágenes del mapa base no se pudieron cargar.' : 'El mapa base está tardando en cargar.'} Las capas de la universidad siguen visibles.</p>}
    <div className="mapa-etiqueta"><span className="punto" />{polygon?.properties.nombre || sede}<span className="mapa-subtitulo">{String(polygon?.properties.municipio || '')}</span></div>
    {resultadoConsulta.activa && <div className="consulta-mapa-aviso" role="status"><span className="consulta-muestra" />{[...collection.features, ...aproximadas].filter(f => clavesConsulta.has(claveLugar(f.properties))).length} de {resultadoConsulta.resultados.length} coincidencias visibles · {consulta.solo ? 'Solo resultados' : 'Con contexto'}</div>}
  </section>
}

export function IconoEncuadre() { return <LocateFixed size={19} aria-hidden="true" /> }
