import { FormEvent, useState } from 'react';
import { api, ApiError } from '../api';
import { Modal } from '../components/Modal';
import type { Cell, Pallet, Warehouse } from '../types';

interface Props {
  cells: Cell[]; initialLocation?: string; onClose: () => void;
  onLoaded: (r: { pallet: Pallet; warehouse: Warehouse }) => void; onConflict: () => void;
}

export default function LoadDialog({ cells, initialLocation, onClose, onLoaded, onConflict }: Props) {
  const [f, setF] = useState({ number: '', barcode: '', product_name: '', quantity: '', location: initialLocation ?? '' });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));
  const storage = cells.filter((c) => !c.is_transfer_point);

  function validate() {
    const e: Record<string, string[]> = {};
    if (!f.number.trim()) e.number = ['Enter the pallet number.'];
    if (!f.barcode.trim()) e.barcode = ['Enter the barcode.'];
    if (!f.product_name.trim()) e.product_name = ['Enter the item name.'];
    if (!/^[1-9]\d{0,6}$/.test(f.quantity.trim())) e.quantity = ['Enter a whole number from 1 to 1,000,000.'];
    if (!f.location) e.location = ['Choose a destination.'];
    return e;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate();
    setFieldErrors(e); setError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await api<{ pallet: Pallet; warehouse: Warehouse }>('/api/warehouse/load/', {
        method: 'POST', body: { ...f, quantity: Number(f.quantity) },
      });
      onLoaded(r);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message); setFieldErrors(err.errors);
        if (['location_occupied', 'conflict'].includes(err.code)) onConflict(); // map was stale: refresh it
      } else setError('Load failed.');
    } finally { setBusy(false); }
  }

  const fe = (k: string) => fieldErrors[k]?.[0];
  return (
    <Modal title="Load pallet" onClose={onClose} testId="load-dialog">
      <form onSubmit={submit} noValidate className="form-grid">
        <p className="muted small">The pallet is palletised at A1, then the shuttle moves it to the destination.</p>
        <label>Pallet number
          <input name="number" value={f.number} onChange={set('number')} maxLength={32} aria-invalid={!!fe('number')} />
          {fe('number') && <span className="field-error">{fe('number')}</span>}
        </label>
        <label>Barcode
          <input name="barcode" value={f.barcode} onChange={set('barcode')} maxLength={64} aria-invalid={!!fe('barcode')} />
          {fe('barcode') && <span className="field-error">{fe('barcode')}</span>}
        </label>
        <label>Item / product name
          <input name="product_name" value={f.product_name} onChange={set('product_name')} maxLength={120} aria-invalid={!!fe('product_name')} />
          {fe('product_name') && <span className="field-error">{fe('product_name')}</span>}
        </label>
        <label>Quantity
          <input name="quantity" inputMode="numeric" value={f.quantity} onChange={set('quantity')} aria-invalid={!!fe('quantity')} />
          {fe('quantity') && <span className="field-error">{fe('quantity')}</span>}
        </label>
        <label>Destination
          <select name="location" value={f.location} onChange={set('location')} aria-invalid={!!fe('location')}>
            <option value="">Choose a location…</option>
            {storage.map((c) => <option key={c.code} value={c.code} disabled={c.state === 'occupied'}>{c.code} {c.state === 'occupied' ? '(occupied)' : '(free)'}</option>)}
          </select>
          {fe('location') && <span className="field-error">{fe('location')}</span>}
        </label>
        {error && <p className="form-error" role="alert" data-testid="load-error">{error}</p>}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Loading…' : 'Load pallet'}</button>
        </div>
      </form>
    </Modal>
  );
}
