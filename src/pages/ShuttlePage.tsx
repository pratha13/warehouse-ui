import { api } from '../api';
import { usePolling } from '../usePolling';
import type { Shuttle } from '../types';

export default function ShuttlePage() {
  const { data, error, loading } = usePolling(() => api<Shuttle>('/api/shuttle/'), 10000);
  return (
    <section>
      <h1>Shuttle</h1>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading && !data && <p className="muted">Loading…</p>}
      {data && (
        <div className="panel shuttle" data-testid="shuttle-card">
          <dl className="facts">
            <div><dt>Identifier</dt><dd data-testid="shuttle-id">{data.identifier}</dd></div>
            <div><dt>Status</dt><dd><span className={`badge badge-${data.status}`} data-testid="shuttle-status">{data.status_display}</span></dd></div>
            <div>
              <dt>Battery</dt>
              <dd>
                <div className="battery" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.battery_percent} aria-label="Battery">
                  <div className={`battery-fill ${data.battery_percent < 20 ? 'low' : ''}`} style={{ width: `${data.battery_percent}%` }} />
                </div>
                <span data-testid="shuttle-battery">{data.battery_percent}%</span>
              </dd>
            </div>
            <div><dt>Last updated</dt><dd>{new Date(data.updated_at).toLocaleString()}</dd></div>
          </dl>
          <p className="muted small">Values are read from the database. While the shuttle is Fault or Offline, load and unload are refused.</p>
        </div>
      )}
    </section>
  );
}
