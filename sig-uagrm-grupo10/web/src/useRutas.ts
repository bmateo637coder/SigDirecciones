import { useCallback, useEffect, useRef, useState } from 'react'
import { calcularRuta } from './datos'
import type { Datos } from './modelo'
import type { Extremo, RutaCalculada } from './rutas'

export type LadoRuta = 'origen' | 'destino'
interface Estado {
  origen: Extremo | null; destino: Extremo | null; soloAccesible: boolean; radio: number
  eligiendo: LadoRuta | null; resultado: RutaCalculada | null; ocupado: boolean; error: string; gps: boolean
}
const inicial: Estado = { origen: null, destino: null, soloAccesible: false, radio: 15, eligiendo: null, resultado: null, ocupado: false, error: '', gps: false }

export function useRutas(datos: Datos) {
  const [estado, setEstado] = useState<Estado>(inicial)
  const request = useRef<AbortController | null>(null)
  const gpsVersion = useRef(0)
  useEffect(() => () => { request.current?.abort(); gpsVersion.current++ }, [])
  const editar = useCallback((cambio: Partial<Estado>) => {
    request.current?.abort(); gpsVersion.current++
    setEstado(prev => ({ ...prev, resultado: null, error: '', ...cambio, ocupado: false, gps: false }))
  }, [])
  const establecer = (lado: LadoRuta, punto: Extremo) => editar({ [lado]: punto, eligiendo: null })
  const calcular = async () => {
    if (!estado.origen || !estado.destino) { setEstado(s => ({ ...s, error: 'Selecciona un origen y un destino con ubicación.' })); return }
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setEstado(s => ({ ...s, resultado: null, ocupado: true, error: '', eligiendo: null }))
    try {
      const resultado = await calcularRuta(datos, { origen: estado.origen, destino: estado.destino, soloAccesible: estado.soloAccesible, radio: estado.radio }, controller.signal)
      if (!controller.signal.aborted) setEstado(s => ({ ...s, resultado, ocupado: false }))
    } catch (e) {
      if (!controller.signal.aborted) setEstado(s => ({ ...s, ocupado: false, error: e instanceof Error ? e.message : 'No se pudo calcular la ruta.' }))
    }
  }
  const miUbicacion = (lado: LadoRuta) => {
    editar({ [lado]: null, eligiendo: null })
    if (!window.isSecureContext || !navigator.geolocation) {
      setEstado(s => ({ ...s, error: 'El GPS necesita un navegador compatible en HTTPS o localhost. Puedes elegir un punto en el mapa.' }))
      return
    }
    const version = ++gpsVersion.current
    setEstado(s => ({ ...s, gps: true }))
    navigator.geolocation.getCurrentPosition(position => {
      if (gpsVersion.current !== version) return
      const { longitude: lon, latitude: lat, accuracy: precision } = position.coords
      establecer(lado, { lon, lat, precision, nombre: 'Mi ubicación' })
    }, e => {
      if (gpsVersion.current !== version) return
      const errors: Record<number, string> = { 1: 'No se concedió el permiso de ubicación.', 2: 'No se pudo obtener tu ubicación.', 3: 'El GPS tardó demasiado en responder.' }
      setEstado(s => ({ ...s, gps: false, error: `${errors[e.code] || 'No se pudo obtener tu ubicación.'} Elige un punto en el mapa o busca un lugar.` }))
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
  }
  const limpiar = useCallback(() => { request.current?.abort(); gpsVersion.current++; setEstado(inicial) }, [])
  return { estado, editar, establecer, calcular, miUbicacion, limpiar }
}
export type ControlRutas = ReturnType<typeof useRutas>
