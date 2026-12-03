import type { Lugar } from './modelo'
import { filtroInicial, type FiltroOficinas } from './directorio'

export default function FiltrosOficinas({ filtro, cambiar, facultades, edificios, cantidad, total, capaActiva, activar, directorio }: {
  filtro: FiltroOficinas; cambiar: (f: FiltroOficinas) => void; facultades: Lugar[]; cantidad: number; total: number
  capaActiva: boolean; activar: () => void; directorio: () => void; edificios: Lugar[]
}) {
  return <section className="filtros-oficinas" aria-label="Filtrar oficinas en el mapa">
    <h2>Oficinas de dirección de carrera</h2>
    <label>Buscar oficina<input type="search" value={filtro.texto} maxLength={200} placeholder="Carrera, responsable, referencia, teléfono…" onChange={e => cambiar({ ...filtro, texto: e.target.value })} /></label>
    <label>Facultad de las oficinas<select value={filtro.facultad} onChange={e => cambiar({ ...filtro, facultad: e.target.value })}><option value="">Todas las facultades</option>{facultades.map(f => <option key={f.id} value={f.codigo}>{f.codigo} · {f.nombre}</option>)}</select></label>
    <label>Verificación de las oficinas<select value={filtro.verificacion} onChange={e => cambiar({ ...filtro, verificacion: e.target.value })}><option value="">Todas las ubicaciones</option><option value="validada">Con verificación de campo o cartográfica</option><option value="verificada">Verificadas en campo</option><option value="cartografica">Con verificación cartográfica</option><option value="pendiente">Sin ninguna verificación</option></select></label>
    <label>Edificio de las oficinas<select value={filtro.edificio || ''} onChange={e => cambiar({ ...filtro, edificio: e.target.value })}><option value="">Todos los edificios</option>{edificios.map(e => <option key={e.id} value={e.id}>{e.codigo} · {e.nombre}</option>)}</select></label>
    <details><summary>Más condiciones de oficina</summary><label>Teléfono de oficina<select value={filtro.contacto || ''} onChange={e => cambiar({ ...filtro, contacto: e.target.value })}><option value="">Con y sin teléfono</option><option value="telefono">Con teléfono registrado</option></select></label><div className="consulta-par"><label>Piso desde<input type="number" step="1" value={filtro.pisoMin || ''} onChange={e => cambiar({ ...filtro, pisoMin: e.target.value })} /></label><label>Piso hasta<input type="number" step="1" value={filtro.pisoMax || ''} onChange={e => cambiar({ ...filtro, pisoMax: e.target.value })} /></label></div></details>
    <button className="texto-boton" onClick={() => cambiar({ ...filtroInicial })}>Limpiar filtros de oficinas</button>
    {filtro.pisoMin?.trim() && filtro.pisoMax?.trim() && Number(filtro.pisoMin) > Number(filtro.pisoMax) && <p role="alert">El piso desde no puede superar el piso hasta.</p>}
    <p role="status">{capaActiva ? cantidad : 0} de {total} ubicaciones visibles en esta sede.</p>
    {!capaActiva && <p>La capa de oficinas está oculta. <button className="texto-boton" onClick={activar}>Mostrar oficinas</button></p>}
    {total === 0 ? <p>No hay ubicaciones disponibles en esta sede. <button className="texto-boton" onClick={directorio}>Consultar directorio completo</button>.</p>
      : cantidad === 0 && <p>No hay oficinas que coincidan con los filtros.</p>}
  </section>
}
