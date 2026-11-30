import type { Datos, Elemento } from './modelo'

// Conserva las referencias de los elementos sin cambios: una consulta nueva no
// debe volver a encuadrar la sede ni reiniciar filtros y formularios.
export function reconciliarDatos(anterior: Datos, nuevo: Datos): Datos {
  if (anterior.meta.origen !== nuevo.meta.origen) return nuevo
  const iguales = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const porId = new Map(anterior.features.map(f => [`${f.properties.capa}:${f.properties.id}`, f]))
  const features = nuevo.features.map(f => {
    const previo = porId.get(`${f.properties.capa}:${f.properties.id}`)
    if (!previo) return f
    if (iguales(previo, f)) return previo
    return { ...f, geometry: iguales(previo.geometry, f.geometry) ? previo.geometry : f.geometry } as Elemento
  })
  const unidades = new Map(anterior.unidades.map(u => [u.id, u]))
  const nuevasUnidades = nuevo.unidades.map(u => iguales(unidades.get(u.id), u) ? unidades.get(u.id)! : u)
  const mismosElementos = features.length === anterior.features.length && features.every((f, i) => f === anterior.features[i])
  const mismasUnidades = nuevasUnidades.length === anterior.unidades.length && nuevasUnidades.every((u, i) => u === anterior.unidades[i])
  const mismaLeyenda = iguales(anterior.leyenda, nuevo.leyenda), mismosTipos = iguales(anterior.tipos, nuevo.tipos)
  if (mismosElementos && mismasUnidades && mismaLeyenda && mismosTipos) return anterior
  return { ...nuevo, features: mismosElementos ? anterior.features : features, unidades: mismasUnidades ? anterior.unidades : nuevasUnidades,
    leyenda: mismaLeyenda ? anterior.leyenda : nuevo.leyenda, tipos: mismosTipos ? anterior.tipos : nuevo.tipos }
}
