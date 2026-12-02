import { useEffect, useMemo } from 'react'
import { MapContainer, TileLayer, GeoJSON, Marker, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import type { Elemento } from './modelo'

const icon = L.divIcon({ className: 'punto-editor', html: '<span aria-hidden="true">↕</span>', iconSize: [44, 44], iconAnchor: [22, 22] })
function Control({ punto, mover, bloqueado }: { punto: [number, number] | null; mover: (p: [number, number]) => void; bloqueado: boolean }) {
  const map = useMap()
  const lon = punto?.[0], lat = punto?.[1]
  useMapEvents({ click: e => { if (!bloqueado) mover([e.latlng.lng, e.latlng.lat]) } })
  useEffect(() => { if (lon !== undefined && lat !== undefined) map.panTo([lat, lon], { animate: false }) }, [map, lon, lat])
  return null
}
export default function EditorPunto({ punto, mover, edificio, edificios = [], sede, bloqueado = false }: { punto: [number, number] | null; mover: (p: [number, number]) => void; edificio?: Elemento; edificios?: Elemento[]; sede?: Elemento; bloqueado?: boolean }) {
  const limites = useMemo(() => sede ? L.geoJSON(sede).getBounds() : undefined, [sede])
  return <div><p>Pulsa el mapa para colocar el punto o arrástralo para ajustar. La base rechaza posiciones a más de 10 m del edificio asignado. El punto se guarda únicamente al enviar el formulario.</p><MapContainer className="mapa-editor" center={punto ? [punto[1], punto[0]] : undefined} bounds={punto ? undefined : limites} zoom={19} maxBounds={limites?.pad(0.15)} minZoom={15}>
    <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">colaboradores de OpenStreetMap</a>' maxNativeZoom={19} maxZoom={21} />
    {edificios.filter(e => e.properties.id !== edificio?.properties.id).map(e => <GeoJSON key={`referencia-${e.properties.id}`} data={e} style={{ color: '#536f67', weight: 1, fillOpacity: 0.16 }} />)}
    {edificio && <GeoJSON key={edificio.properties.id} data={edificio} />}
    {sede && <GeoJSON key={`sede-${sede.properties.id}`} data={sede} style={{ fillOpacity: 0.03, weight: 2 }} />}
    {punto && <Marker position={[punto[1], punto[0]]} icon={icon} draggable={!bloqueado} eventHandlers={{ dragend: e => { if (!bloqueado) { const p = e.target.getLatLng(); mover([p.lng, p.lat]) } } }} />}
    <Control punto={punto} mover={mover} bloqueado={bloqueado} />
  </MapContainer>{punto ? <p>Longitud: {punto[0].toFixed(7)} · Latitud: {punto[1].toFixed(7)}</p> : <p>No se ha seleccionado ninguna ubicación.</p>}</div>
}
