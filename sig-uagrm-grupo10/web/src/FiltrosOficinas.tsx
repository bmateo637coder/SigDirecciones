import type { Lugar } from './modelo'
import { filtroInicial, type FiltroOficinas } from './directorio'

export default function FiltrosOficinas({ filtro, cambiar, facultades, cantidad, total, capaActiva, activar, directorio }: {
  filtro: FiltroOficinas; cambiar: (f: FiltroOficinas) => void; facultades: Lugar[]; cantidad: number; total: number
  capaActiva: boolean; activar: () => void; directorio: () => void
}) {
  return <section className="filtros-oficinas" aria-label="Filtrar oficinas en el mapa">
    <h2>Oficinas de dirección de carrera</h2>
    <p>Estos filtros cambian los puntos de oficinas; las demás capas sirven de referencia.</p>
    <label>Buscar oficina<input type="search" value={filtro.texto} maxLength={200} placeholder="Carrera, responsable, referencia, teléfono…" onChange={e => cambiar({ ...filtro, texto: e.target.value })} /></label>
    <label>Facultad de las oficinas<select value={filtro.facultad} onChange={e => cambiar({ ...filtro, facultad: e.target.value })}><option value="">Todas las facultades</option>{facultades.map(f => <option key={f.id} value={f.codigo}>{f.codigo} · {f.nombre}</option>)}</select></label>
    <label>Verificación de las oficinas<select value={filtro.verificacion} onChange={e => cambiar({ ...filtro, verificacion: e.target.value })}><option value="">Todas las oficinas GPS</option><option value="verificada">Verificadas en campo</option></select></label>
    <button className="texto-boton" onClick={() => cambiar({ ...filtroInicial })}>Limpiar filtros de oficinas</button>
    <p role="status">{capaActiva ? cantidad : 0} de {total} oficinas GPS visibles en esta sede.</p>
    {!capaActiva && <p>La capa de oficinas está oculta. <button className="texto-boton" onClick={activar}>Mostrar oficinas</button></p>}
    {total === 0 ? <p>Todavía no hay oficinas GPS registradas en esta sede. <button className="texto-boton" onClick={directorio}>Consultar directorio completo</button>.</p>
      : cantidad === 0 && <p>No hay oficinas que coincidan con los filtros.</p>}
  </section>
}
