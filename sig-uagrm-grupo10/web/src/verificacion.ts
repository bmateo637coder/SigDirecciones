import { texto, type Lugar } from './modelo'

export type MetodoVerificacion = 'campo' | 'cartografia' | 'pendiente'

// La revisión geométrica no confirma la existencia ni la posición del despacho.
export function metodoVerificacion(lugar: Lugar): MetodoVerificacion {
  if (lugar.referencia_aproximada === true) {
    return lugar.interior_edificio_validado === true && lugar.interior_sede_validado === true ? 'cartografia' : 'pendiente'
  }
  return texto(lugar.verificado_en).trim() ? 'campo' : 'pendiente'
}

export function coincideVerificacion(lugar: Lugar, filtro = ''): boolean {
  const metodo = metodoVerificacion(lugar)
  if (filtro === 'validada') return metodo !== 'pendiente'
  if (filtro === 'verificada') return metodo === 'campo'
  if (filtro === 'cartografica') return metodo === 'cartografia'
  if (filtro === 'pendiente') return metodo === 'pendiente'
  return true
}
