import { useState } from 'react';
import { api, ApiError } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../components/Toast';
import { usePolling } from '../usePolling';
import type { Cell, Warehouse } from '../types';
import LoadDialog from './LoadDialog';

const COLS = ['A', 'B', 'C', 'D', 'E'];
const LABEL = { free: 'Free', occupied: 'Occupied', transfer: 'Transfer point' } as const;

export default function MapPage() {
  const { can } = useAuth();
  const toast = useToast();
  const { data, error, loading, refresh, setFresh } = usePolling(() => api<Warehouse>('/api/warehouse/'), 3000);
  const [selected, setSelected] = useState<string | null>(null);
  const [loadOpen, setLoadOpen] = useState<{ location?: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <p className="muted">Loading warehouse…</p>;
  if (!data) return <p className="form-error" role="alert">{error ?? 'Could not load the warehouse.'}</p>;

  const byCode = new Map(data.locations.map((c) => [c.code, c]));
  const sel = selected ? byCode.get(selected) ?? null : null;
  const rows = [1, 2, 3, 4, 5];

  async function unload(cell: Cell) {
    setBusy(true);
    try {
      const r = await api<{ unloaded: { number: string; from_location: string }; warehouse: Warehouse }>(
        `/api/locations/${cell.code}/unload/`, { method: 'POST' });
      setFresh(r.warehouse);
      toast('success', `Pallet ${r.unloaded.number} unloaded from ${r.unloaded.from_location} and returned to A1.`);
    } catch (e) {
      toast('error', e instanceof ApiError ? e.message : 'Unload failed.');
      refresh();
    } finally { setBusy(false); setConfirming(false); }
  }

  return (
    <section>
      <div className="page-head">
        <h1>Warehouse floor</h1>
        <div className="summary" data-testid="summary" aria-live="polite">
          <span><strong data-testid="count-occupied">{data.summary.occupied}</strong> occupied</span>
          <span><strong data-testid="count-free">{data.summary.free}</strong> free</span>
        </div>
        {can.operate && <button className="btn btn-primary" onClick={() => setLoadOpen({})}>Load pallet</button>}
      </div>
      {error && <p className="banner" role="alert">Connection problem: {error} Showing last known state; retrying…</p>}

      <div className="map-layout">
        <div>
          <div className="grid" role="grid" aria-label="Warehouse floor, 5 by 5">
            <div className="grid-corner" />
            {COLS.map((c) => <div key={c} className="axis" aria-hidden="true">{c}</div>)}
            {rows.map((r) => (
              <div key={r} className="grid-row" role="row">
                <div className="axis" aria-hidden="true">{r}</div>
                {COLS.map((c) => {
                  const cell = byCode.get(`${c}${r}`)!;
                  return (
                    <button key={cell.code} role="gridcell" data-testid={`cell-${cell.code}`} data-state={cell.state}
                      className={`cell cell-${cell.state} ${selected === cell.code ? 'is-selected' : ''}`}
                      aria-pressed={selected === cell.code}
                      aria-label={`${cell.code}, ${LABEL[cell.state]}${cell.pallet ? `, pallet ${cell.pallet.number}` : ''}`}
                      onClick={() => { setSelected(cell.code); setConfirming(false); }}>
                      <span className="cell-code">{cell.code}</span>
                      <span className="cell-state">{cell.state === 'transfer' ? '⇄ Transfer' : cell.state === 'occupied' ? '■ Occupied' : '□ Free'}</span>
                      {cell.pallet && <span className="cell-pallet">{cell.pallet.number}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <ul className="legend" aria-label="Legend">
            <li><span className="swatch swatch-free" />□ Free storage</li>
            <li><span className="swatch swatch-occupied" />■ Occupied storage</li>
            <li><span className="swatch swatch-transfer" />⇄ A1 transfer point</li>
          </ul>
        </div>

        <aside className="panel details" aria-live="polite" data-testid="details">
          {!sel && <p className="muted">Select a location to see what is stored there.</p>}
          {sel && <>
            <h2>{sel.code} <span className={`badge badge-${sel.state}`}>{LABEL[sel.state]}</span></h2>
            {sel.state === 'transfer' && <p className="muted">Pallets enter and leave the warehouse here. It never stores stock.</p>}
            {sel.state === 'free' && <>
              <p className="muted">Nothing stored here.</p>
              {can.operate && <button className="btn btn-primary" onClick={() => setLoadOpen({ location: sel.code })}>Load pallet to {sel.code}</button>}
            </>}
            {sel.pallet && <>
              <dl className="facts" data-testid="pallet-details">
                <div><dt>Pallet number</dt><dd data-testid="d-number">{sel.pallet.number}</dd></div>
                <div><dt>Barcode</dt><dd data-testid="d-barcode">{sel.pallet.barcode}</dd></div>
                <div><dt>Item</dt><dd data-testid="d-item">{sel.pallet.product_name}</dd></div>
                <div><dt>Quantity</dt><dd data-testid="d-qty">{sel.pallet.quantity.toLocaleString()}</dd></div>
                <div><dt>Loaded</dt><dd>{new Date(sel.pallet.loaded_at).toLocaleString()}{sel.pallet.loaded_by ? ` by ${sel.pallet.loaded_by}` : ''}</dd></div>
              </dl>
              {can.operate && !confirming && <button className="btn btn-danger" onClick={() => setConfirming(true)}>Unload</button>}
              {can.operate && confirming && (
                <div className="confirm">
                  <p>Return pallet {sel.pallet.number} to A1 and remove it from stock?</p>
                  <div className="actions">
                    <button className="btn" onClick={() => setConfirming(false)}>Keep it</button>
                    <button className="btn btn-danger" disabled={busy} onClick={() => unload(sel)} data-testid="confirm-unload">{busy ? 'Unloading…' : 'Confirm unload'}</button>
                  </div>
                </div>
              )}
              {!can.operate && <p className="muted small">Your role is read-only.</p>}
            </>}
          </>}
        </aside>
      </div>

      {loadOpen && (
        <LoadDialog cells={data.locations} initialLocation={loadOpen.location} onClose={() => setLoadOpen(null)}
          onConflict={refresh}
          onLoaded={({ pallet, warehouse }) => {
            setFresh(warehouse); setLoadOpen(null); setSelected(pallet.location); setConfirming(false);
            toast('success', `Pallet ${pallet.number} loaded to ${pallet.location}.`);
          }} />
      )}
    </section>
  );
}
