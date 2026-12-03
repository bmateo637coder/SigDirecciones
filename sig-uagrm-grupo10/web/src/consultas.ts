import { normalizar, titulos, type Capa, type Datos, type Elemento, type Lugar } from './modelo'
import { relacionadas } from './geometriaConsulta'
import { metodoVerificacion } from './verificacion'

export type CapaConsulta = Capa | 'todas'
export type Operador = 'contiene' | 'no_contiene' | 'igual' | 'distinto' | 'mayor' | 'menor' | 'entre' | 'uno_de' | 'con' | 'sin'
export interface Condicion { campo: string; operador: Operador; valor: string; hasta?: string }
export interface Grupo { texto: string; modo: 'todas' | 'alguna'; condiciones: Condicion[] }
export interface Cruce extends Grupo { capa: Capa; relacion: 'cerca' | 'interseca' | 'edificio'; metros: string; coincidencia?: 'alguna' | 'ninguna' | 'todas' }
export interface Consulta extends Grupo { capa: CapaConsulta; cruce: Cruce | null; solo: boolean; mostrarReferencias?: boolean }
export interface Campo { id: string; nombre: string; tipo: 'texto' | 'opcion' | 'numero' | 'booleano' | 'fecha' }
export interface Opcion { valor: string; nombre: string; cantidad: number }
export interface ResultadoConsulta { activa: boolean; resultados: Elemento[]; referencias: Elemento[]; errores: string[]; total: number }
export const consultaInicial = (): Consulta => ({ capa: 'todas', texto: '', modo: 'todas', condiciones: [], cruce: null, solo: false })
export const claveLugar = (p: Lugar) => `${p.capa}:${p.id}`
const campo = (id: string, nombre: string, tipo: Campo['tipo'] = 'texto'): Campo => ({ id, nombre, tipo })
const comunes = [campo('nombre', 'Nombre'), campo('codigo', 'Código')]
const tipados = [campo('tipo', 'Tipo', 'opcion'), campo('categoria', 'Categoría', 'opcion')]
const verificacion = campo('verificado_en', 'Fecha de verificación en campo', 'fecha')
const propios: Record<Capa, Campo[]> = {
  sede: [campo('tipo', 'Tipo de sede', 'opcion'), campo('municipio', 'Municipio', 'opcion'), campo('direccion', 'Dirección'), campo('area_m2', 'Superficie (m²)', 'numero')],
  edificio: [campo('uso', 'Uso del edificio', 'opcion'), campo('pisos', 'Número de pisos', 'numero'), campo('ascensor', 'Tiene ascensor', 'booleano'), campo('area_m2', 'Superficie (m²)', 'numero')],
  ambiente: [...tipados, campo('facultad', 'Facultad', 'opcion'), campo('unidad_codigo', 'Carrera o unidad', 'opcion'), campo('edificio', 'Edificio', 'opcion'), campo('piso', 'Piso', 'numero'), campo('responsable', 'Responsable'), campo('encargado', 'Encargado'), campo('telefono', 'Teléfono'), campo('referencia', 'Referencia'), campo('servicios', 'Servicios'), campo('horario', 'Horario'), campo('metodo_verificacion', 'Método de verificación', 'opcion'), verificacion],
  punto_interes: [...tipados, campo('edificio', 'Edificio', 'opcion'), campo('piso', 'Piso', 'numero'), campo('accesible', 'Accesibilidad registrada', 'booleano'), campo('extintor_agente', 'Agente del extintor', 'opcion'), campo('extintor_kg', 'Capacidad del extintor (kg)', 'numero'), campo('extintor_vence', 'Vencimiento del extintor', 'fecha'), verificacion],
  area: [...tipados, campo('material', 'Material', 'opcion'), campo('acceso', 'Acceso', 'opcion'), campo('capacidad', 'Capacidad', 'numero'), campo('area_m2', 'Superficie (m²)', 'numero'), campo('unidad_codigo', 'Unidad responsable', 'opcion'), verificacion],
  via: [...tipados, campo('superficie', 'Superficie de la vía', 'opcion'), campo('techado', 'Tiene techo', 'booleano'), campo('accesible', 'Accesibilidad registrada', 'booleano'), campo('longitud_m', 'Longitud (m)', 'numero'), verificacion],
}
export const camposConsulta = (capa: CapaConsulta): Campo[] => capa === 'todas' ? comunes : [...comunes, ...propios[capa]]
export const operadores = (tipo: Campo['tipo']): { valor: Operador; nombre: string }[] => [
  ...(tipo === 'texto' ? [{ valor: 'contiene' as const, nombre: 'contiene' }, { valor: 'no_contiene' as const, nombre: 'no contiene' }] : []),
  ...(tipo === 'opcion' ? [{ valor: 'uno_de' as const, nombre: 'es uno de varios' }] : []),
  { valor: 'igual', nombre: tipo === 'fecha' ? 'es el día' : 'es igual a' },
  { valor: 'distinto', nombre: 'es diferente de' },
  ...(['numero', 'fecha'].includes(tipo) ? [{ valor: 'mayor' as const, nombre: tipo === 'fecha' ? 'es desde' : 'es mayor o igual a' }, { valor: 'menor' as const, nombre: tipo === 'fecha' ? 'es hasta' : 'es menor o igual a' }] : []),
  ...(['numero', 'fecha'].includes(tipo) ? [{ valor: 'entre' as const, nombre: 'está entre (inclusive)' }] : []),
  { valor: 'con', nombre: 'tiene dato' }, { valor: 'sin', nombre: 'sin dato' },
]
export const nuevaCondicion = (capa: CapaConsulta): Condicion => ({ campo: camposConsulta(capa)[2]?.id || 'nombre', operador: camposConsulta(capa)[2]?.tipo === 'texto' || capa === 'todas' ? 'contiene' : 'igual', valor: '' })

export function contextoConsulta(datos: Datos) {
  const unidades = new Map(datos.unidades.map(u => [u.id, u]))
  const facultad = (id: unknown): Lugar | undefined => {
    let unidad = unidades.get(Number(id))
    const visitados = new Set<number>()
    while (unidad && !visitados.has(unidad.id)) {
      if (unidad.tipo === 'facultad') return unidad
      visitados.add(unidad.id); unidad = unidades.get(Number(unidad.padre_id))
    }
    return undefined
  }
  return (p: Lugar, id: string): unknown => id === 'facultad' ? facultad(p.unidad_id)?.codigo
    : id === 'unidad_codigo' ? unidades.get(Number(p.unidad_id))?.codigo : id === 'metodo_verificacion' ? metodoVerificacion(p) : p[id]
}
type Leer = ReturnType<typeof contextoConsulta>
const vacio = (valor: unknown) => valor === null || valor === undefined || valor === '' || Array.isArray(valor) && valor.length === 0
const etiquetas: Record<string, string> = { true: 'Sí', false: 'No', publico: 'Público', restringido: 'Restringido', academico: 'Académico', administrativo: 'Administrativo', servicios: 'Servicios', deportivo: 'Deportivo', mixto: 'Mixto', cesped_natural: 'Césped natural', cesped_sintetico: 'Césped sintético', campo: 'Verificación en campo', cartografia: 'Verificación cartográfica', pendiente: 'Sin verificación' }
export const etiquetaValor = (v: unknown) => vacio(v) ? 'Sin dato' : etiquetas[String(v)] || String(v).replaceAll('_', ' ')

export function opcionesCampo(datos: Datos, sede: string, capa: CapaConsulta, id: string, grupo?: Grupo): Opcion[] {
  const leer = contextoConsulta(datos), opciones = new Map<string, Opcion>()
  const enumeraciones: Record<string, string[]> = {
    uso: ['academico', 'administrativo', 'servicios', 'deportivo', 'mixto'], acceso: ['publico', 'restringido'],
    material: ['cesped_natural', 'cesped_sintetico', 'cemento', 'tierra', 'pavimento', 'ripio'],
    superficie: ['asfalto', 'cemento', 'adoquin', 'tierra', 'ripio'], extintor_agente: ['PQS', 'CO2', 'AGUA', 'ESPUMA', 'K'],
  }
  for (const valor of enumeraciones[id] || []) opciones.set(valor, { valor, nombre: etiquetaValor(valor), cantidad: 0 })
  if (id === 'tipo' || id === 'categoria') datos.leyenda.filter(l => l.capa === capa).forEach(l => {
    const valor = id === 'tipo' ? l.tipo : l.categoria
    opciones.set(valor, { valor, nombre: id === 'tipo' ? l.nombre : etiquetaValor(valor), cantidad: 0 })
  })
  if (id === 'facultad' || id === 'unidad_codigo') datos.unidades.filter(u => id === 'facultad' ? u.tipo === 'facultad' : true).forEach(u => opciones.set(u.codigo, { valor: u.codigo, nombre: `${u.codigo} · ${u.nombre}`, cantidad: 0 }))
  if (id === 'edificio') datos.features.filter(f => f.properties.capa === 'edificio' && f.properties.sede === sede).forEach(f => opciones.set(f.properties.codigo, { valor: f.properties.codigo, nombre: f.properties.codigo, cantidad: 0 }))
  for (const f of datos.features) if (f.properties.sede === sede && (capa === 'todas' || f.properties.capa === capa)) {
    const valor = leer(f.properties, id)
    if (vacio(valor)) continue
    const key = String(valor), anterior = opciones.get(key)
    opciones.set(key, { valor: key, nombre: anterior?.nombre || etiquetaValor(valor), cantidad: (anterior?.cantidad || 0) + (!grupo || cumple(f.properties, grupo, capa, leer) ? 1 : 0) })
  }
  return [...opciones.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true }))
}
export function seleccionMultiple(valor: string): string[] {
  try { const v: unknown = JSON.parse(valor); return Array.isArray(v) && v.length <= 50 && v.every(x => typeof x === 'string' && x.trim()) ? v : [] } catch { return [] }
}
const fechaValida = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v
function erroresGrupo(grupo: Grupo, capa: CapaConsulta): string[] {
  const campos = camposConsulta(capa)
  return grupo.condiciones.flatMap((c, i) => {
    const field = campos.find(f => f.id === c.campo)
    const prefix = `Condición ${i + 1}: `
    if (!field || !operadores(field.tipo).some(o => o.valor === c.operador)) return [prefix + 'selecciona un campo y una comparación válidos.']
    if (['con', 'sin'].includes(c.operador)) return []
    if (c.operador === 'uno_de') return seleccionMultiple(c.valor).length ? [] : [prefix + 'elige al menos una opción.']
    if (!c.valor.trim()) return [prefix + 'completa el valor.']
    if (field.tipo === 'numero' && !Number.isFinite(Number(c.valor))) return [prefix + 'escribe un número válido.']
    if (field.tipo === 'booleano' && !['true', 'false'].includes(c.valor)) return [prefix + 'elige Sí o No.']
    if (field.tipo === 'fecha' && !fechaValida(c.valor)) return [prefix + 'elige una fecha válida.']
    if (c.operador === 'entre') {
      if (!c.hasta?.trim() || (field.tipo === 'numero' ? !Number.isFinite(Number(c.hasta)) || Number(c.valor) > Number(c.hasta) : !fechaValida(c.hasta) || c.valor > c.hasta)) return [prefix + 'completa un rango válido, de menor a mayor.']
    }
    return []
  })
}
function cumple(p: Lugar, grupo: Grupo, capa: CapaConsulta, leer: Leer): boolean {
  const campos = camposConsulta(capa)
  const termino = normalizar(grupo.texto.trim()).split(/\s+/).filter(Boolean)
  const valores = [...campos.map(c => leer(p, c.id)), p.tipo_nombre, p.alias, p.unidad_nombre, p.edificio_nombre, p.referencia, p.nota, p.descripcion]
  const texto = normalizar(valores.flatMap(v => Array.isArray(v) ? v : [v]).filter(v => !vacio(v)).join(' '))
  if (!termino.every(t => texto.includes(t))) return false
  const comprobar = (c: Condicion) => {
    const valor = leer(p, c.campo), field = campos.find(f => f.id === c.campo)!
    if (c.operador === 'sin') return vacio(valor)
    if (c.operador === 'con') return !vacio(valor)
    // Desconocido no equivale a «No», cero, ni «diferente de».
    if (vacio(valor)) return false
    const a = field.tipo === 'numero' ? Number(valor) : field.tipo === 'fecha' ? String(valor).slice(0, 10) : normalizar(Array.isArray(valor) ? valor.join(' ') : String(valor))
    const b = field.tipo === 'numero' ? Number(c.valor) : field.tipo === 'fecha' ? c.valor : normalizar(c.valor.trim())
    if (typeof a === 'number' && !Number.isFinite(a)) return false
    switch (c.operador) {
      case 'contiene': return String(a).includes(String(b))
      case 'no_contiene': return !String(a).includes(String(b))
      case 'uno_de': return seleccionMultiple(c.valor).some(v => normalizar(v.trim()) === a)
      case 'entre': return a >= b && a <= (field.tipo === 'numero' ? Number(c.hasta) : c.hasta!)
      case 'igual': return a === b
      case 'distinto': return a !== b
      case 'mayor': return a >= b
      case 'menor': return a <= b
    }
  }
  return !grupo.condiciones.length || (grupo.modo === 'todas' ? grupo.condiciones.every(comprobar) : grupo.condiciones.some(comprobar))
}
const edificioId = (p: Lugar) => p.capa === 'edificio' ? p.id : typeof p.edificio_id === 'number' ? p.edificio_id : null
export function consultarCapas(datos: Datos, sede: string, consulta: Consulta): ResultadoConsulta {
  const leer = contextoConsulta(datos), presentes = datos.features.filter(f => f.properties.sede === sede)
  const base = presentes.filter(f => consulta.capa === 'todas' || f.properties.capa === consulta.capa)
  const activa = consulta.capa !== 'todas' || !!consulta.texto.trim() || consulta.condiciones.length > 0 || consulta.cruce !== null
  const cruce = consulta.cruce
  const errores = erroresGrupo(consulta, consulta.capa)
  if (cruce) {
    errores.push(...erroresGrupo(cruce, cruce.capa).map(e => `Otra capa · ${e}`))
    if (cruce.relacion === 'cerca' && (!cruce.metros.trim() || !Number.isFinite(Number(cruce.metros)) || Number(cruce.metros) < 0 || Number(cruce.metros) > 1000)) errores.push('La distancia debe estar entre 0 y 1000 metros.')
    if (cruce.relacion === 'edificio' && (consulta.capa !== 'todas' && !['edificio', 'ambiente', 'punto_interes'].includes(consulta.capa) || !['edificio', 'ambiente', 'punto_interes'].includes(cruce.capa))) errores.push('El vínculo de edificio solo existe entre edificios, ambientes y puntos de interés.')
  }
  const referencias = cruce && !errores.length ? presentes.filter(f => f.properties.capa === cruce.capa && cumple(f.properties, cruce, cruce.capa, leer)) : []
  const relacion = (f: Elemento, r: Elemento) => {
    if (!cruce) return false
    if (claveLugar(f.properties) === claveLugar(r.properties)) return false
    if (cruce.relacion === 'edificio') { const id = edificioId(f.properties); return id !== null && id === edificioId(r.properties) }
    return relacionadas(f.geometry, r.geometry, cruce.relacion === 'interseca' ? 0 : Number(cruce.metros))
  }
  const cumpleCruce = (f: Elemento) => {
    if (!cruce) return true
    const candidatas = referencias.filter(r => claveLugar(r.properties) !== claveLugar(f.properties))
    if (cruce.coincidencia === 'ninguna') return !candidatas.some(r => relacion(f, r))
    if (cruce.coincidencia === 'todas') return candidatas.length > 0 && candidatas.every(r => relacion(f, r))
    return candidatas.some(r => relacion(f, r))
  }
  const resultados = errores.length ? [] : base.filter(f => cumple(f.properties, consulta, consulta.capa, leer) && cumpleCruce(f))
  return { activa, resultados, referencias, errores, total: base.length }
}
export function visibleEnConsulta(p: Lugar, consulta: Consulta, resultado: ResultadoConsulta, claves: ReadonlySet<string>): boolean {
  if (!resultado.activa) return true
  if (consulta.capa === 'todas' || p.capa === consulta.capa) return claves.has(claveLugar(p))
  return !consulta.solo || p.capa === 'sede'
}
export function resumenConsulta(consulta: Consulta): string {
  const resumir = (g: Grupo, capa: CapaConsulta) => {
    const atributos = g.condiciones.map(c => {
      const f = camposConsulta(capa).find(x => x.id === c.campo)
      return `${f?.nombre || c.campo} ${operadores(f?.tipo || 'texto').find(o => o.valor === c.operador)?.nombre || ''}${['con', 'sin'].includes(c.operador) ? '' : ` ${c.operador === 'uno_de' ? seleccionMultiple(c.valor).map(etiquetaValor).join(', ') : c.valor.trim() ? etiquetaValor(c.valor) : '(pendiente)'}${c.operador === 'entre' ? ` y ${c.hasta || '(pendiente)'}` : ''}`}`
    }).join(g.modo === 'todas' ? ' y ' : ' o ')
    const texto = g.texto.trim() ? `«${g.texto.trim()}»` : ''
    return texto && atributos ? `${texto} y (${atributos})` : texto || atributos
  }
  const c = consulta.cruce
  return `${consulta.capa === 'todas' ? 'Todas las capas' : titulos[consulta.capa]}${resumir(consulta, consulta.capa) ? `: ${resumir(consulta, consulta.capa)}` : ''}${c ? ` · ${c.coincidencia === 'ninguna' ? 'Sin relación: ' : c.coincidencia === 'todas' ? 'Con todos: ' : ''}${c.relacion === 'cerca' ? `a ≤ ${c.metros} m de` : c.relacion === 'edificio' ? 'en el mismo edificio que' : 'intersectan'} ${titulos[c.capa]}${resumir(c, c.capa) ? ` (${resumir(c, c.capa)})` : ''}` : ''}`
}
