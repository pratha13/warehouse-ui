import { api } from '../api';
import { usePolling } from '../usePolling';
import type { Dashboard, HistoryPoint } from '../types';

const dayLabel = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const SOURCE: Record<string, string> = { live: 'Live (today)', sample: 'Sample', recorded: 'Recorded', carried_forward: 'No activity', none: 'No data' };

function Chart({ points }: { points: HistoryPoint[] }) {
  const W = 640, H = 260, pad = { l: 36, r: 8, t: 12, b: 34 };
  const cap = Math.max(...points.map((p) => p.capacity), 1);
  const bw = (W - pad.l - pad.r) / points.length;
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / cap);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" data-testid="history-chart"
      aria-label={`Occupied and free storage locations per day for the last ${points.length} days`}>
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(cap * t)} y2={y(cap * t)} className="gridline" />
          <text x={pad.l - 6} y={y(cap * t) + 4} textAnchor="end" className="tick">{Math.round(cap * t)}</text></g>
      ))}
      {points.map((p, i) => {
        const x = pad.l + i * bw + bw * 0.15, w = bw * 0.7;
        return (
          <g key={p.date} data-testid={`bar-${p.date}`}>
            {p.occupied !== null && p.free !== null ? <>
              <rect x={x} y={y(p.occupied)} width={w} height={y(0) - y(p.occupied)} className="bar-occupied" />
              <rect x={x} y={y(p.capacity)} width={w} height={y(p.occupied) - y(p.capacity)} className="bar-free" />
              <text x={x + w / 2} y={Math.min(y(p.occupied) + 14, y(0) - 4)} textAnchor="middle" className="bar-label on-dark">{p.occupied}</text>
            </> : <text x={x + w / 2} y={y(0) - 6} textAnchor="middle" className="tick">–</text>}
            <text x={x + w / 2} y={H - 12} textAnchor="middle" className="tick">{dayLabel(p.date).split(', ')[0]}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function DashboardPage() {
  const { data, error, loading } = usePolling(() => api<Dashboard>('/api/dashboard/'), 5000);
  if (loading && !data) return <p className="muted">Loading dashboard…</p>;
  if (!data) return <p className="form-error" role="alert">{error ?? 'Could not load the dashboard.'}</p>;
  const c = data.current;
  return (
    <section>
      <h1>Auditor dashboard</h1>
      {error && <p className="banner" role="alert">Connection problem: {error}</p>}
      <div className="stats" data-testid="stats">
        <div className="stat"><span className="stat-n" data-testid="stat-occupied">{c.occupied}</span><span>occupied of {c.capacity}</span></div>
        <div className="stat"><span className="stat-n" data-testid="stat-free">{c.free}</span><span>free</span></div>
        <div className="stat"><span className="stat-n">{c.occupancy_percent}%</span><span>occupancy</span></div>
        <div className="stat"><span className="stat-n">{c.total_units.toLocaleString()}</span><span>units in stock</span></div>
      </div>

      <div className="panel">
        <h2>Occupancy, last 7 days</h2>
        <Chart points={data.history} />
        <ul className="legend"><li><span className="swatch swatch-solid" />Occupied</li><li><span className="swatch swatch-free" />Free capacity</li></ul>
        <p className="muted small">Each day shows its closing state: the occupied count after that day’s last load or unload. Days without activity repeat the previous day. Today is live. Earlier demo days are seeded sample data.</p>
        <div className="table-wrap">
          <table data-testid="history-table">
            <thead><tr><th>Day</th><th>Occupied</th><th>Free</th><th>Source</th></tr></thead>
            <tbody>{data.history.map((p) => (
              <tr key={p.date}><td>{dayLabel(p.date)}</td><td>{p.occupied ?? '–'}</td><td>{p.free ?? '–'}</td><td>{SOURCE[p.source] ?? p.source}</td></tr>))}</tbody>
          </table>
        </div>
      </div>

      <div className="two-col">
        <div className="panel">
          <h2>Pallets in stock ({data.pallets.length})</h2>
          {data.oldest_pallet && <p className="muted small">Longest in stock: {data.oldest_pallet.number} at {data.oldest_pallet.location}, since {new Date(data.oldest_pallet.loaded_at).toLocaleString()}.</p>}
          <div className="table-wrap">
            <table data-testid="pallet-table">
              <thead><tr><th>Location</th><th>Pallet</th><th>Barcode</th><th>Item</th><th>Qty</th><th>Loaded</th></tr></thead>
              <tbody>
                {data.pallets.length === 0 && <tr><td colSpan={6} className="muted">The warehouse is empty. Load a pallet to get started.</td></tr>}
                {data.pallets.map((p) => (
                  <tr key={p.id}><td><strong>{p.location}</strong></td><td>{p.number}</td><td>{p.barcode}</td><td>{p.product_name}</td><td>{p.quantity.toLocaleString()}</td><td>{new Date(p.loaded_at).toLocaleDateString()}</td></tr>))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="panel">
          <h2>Recent activity</h2>
          <ul className="events" data-testid="events">
            {data.recent_events.map((e) => (
              <li key={e.id}><span className={`badge badge-${e.action}`}>{e.action === 'load' ? 'Load' : 'Unload'}</span>{' '}
                <strong>{e.pallet_number}</strong> {e.action === 'load' ? 'to' : 'from'} {e.location_code}
                <div className="muted small">{e.product_name} × {e.quantity} · {e.performed_by_username} · {new Date(e.created_at).toLocaleString()}</div></li>))}
          </ul>
        </div>
      </div>
    </section>
  );
}
