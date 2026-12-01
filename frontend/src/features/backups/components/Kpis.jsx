/**
 * Resumen visual de cantidades de copias en la vista actual.
 * Cada KPI es clickeable y navega a la vista de copias filtrada.
 */
export default function Kpis({ n, total, onNavigate }) {
  const items = [
    ['er', n.p, 'Fallos confirmados', 'pend'],
    ['er critico', n.crit, 'Críticos', 'crit'],
    ['er grave', n.grave, 'Graves', 'grave'],
    ['wa', n.wa, 'Advertencias', 'warning'],
    ['run', n.run, 'En curso', 'running'],
    ['inc', n.inc, 'Pendientes clasificación', 'inc'],
    ['ok', n.o, 'Correctas', 'ok'],
    ['', total, 'Total', 'todos'],
  ];
  return (
    <div className="kpis">
      {items.map(([k, v, t, filtro]) => (
        <div key={t} className={'kpi ' + k}
          role="button" tabIndex={0}
          onClick={() => onNavigate && onNavigate(`/copias?filtro=${filtro}`)}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate && onNavigate(`/copias?filtro=${filtro}`); } }}
          style={{ cursor: onNavigate ? 'pointer' : 'default' }}>
          <b>{v}</b>
          <span>{t}</span>
        </div>
      ))}
    </div>
  );
}