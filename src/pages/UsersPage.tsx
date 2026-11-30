import { FormEvent, useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { useToast } from '../components/Toast';
import type { User } from '../types';

export default function UsersPage() {
  const toast = useToast();
  const [users, setUsers] = useState<User[] | null>(null);
  const [form, setForm] = useState({ username: '', password: '', role: 'technician' });
  const [formErr, setFormErr] = useState<Record<string, string[]>>({});
  const [resetFor, setResetFor] = useState<number | null>(null);
  const [newPw, setNewPw] = useState('');

  const load = useCallback(() => api<User[]>('/api/users/').then(setUsers).catch((e) => toast('error', e.message)), [toast]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast('success', ok); await load(); return true; }
    catch (e) { toast('error', e instanceof ApiError ? (e.errors.password?.[0] ?? e.message) : 'Request failed.'); return false; }
  };

  async function create(e: FormEvent) {
    e.preventDefault(); setFormErr({});
    try {
      await api('/api/users/', { method: 'POST', body: form });
      toast('success', `User ${form.username} created.`);
      setForm({ username: '', password: '', role: 'technician' }); load();
    } catch (err) { if (err instanceof ApiError) { setFormErr(err.errors); if (!Object.keys(err.errors).length) toast('error', err.message); } }
  }

  return (
    <section>
      <h1>Users</h1>
      <form className="panel form-grid" onSubmit={create} aria-label="Create user" data-testid="create-user">
        <h2>Create user</h2>
        <label>Username<input name="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} autoComplete="off" />
          {formErr.username && <span className="field-error">{formErr.username[0]}</span>}</label>
        <label>Password<input name="password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
          {formErr.password && <span className="field-error">{formErr.password[0]}</span>}
          <span className="muted small">At least 10 characters, no spaces.</span></label>
        <label>Role<select name="role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          <option value="technician">Technician</option><option value="auditor">Auditor</option></select></label>
        <div className="actions"><button className="btn btn-primary" disabled={!form.username || !form.password}>Create user</button></div>
      </form>

      <div className="panel">
        <h2>All users</h2>
        {!users ? <p className="muted">Loading…</p> : (
          <div className="table-wrap">
            <table data-testid="users-table">
              <thead><tr><th>Username</th><th>Role</th><th>Access</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} data-testid={`user-row-${u.username}`} className={u.is_active ? '' : 'row-removed'}>
                    <td><strong>{u.username}</strong></td>
                    <td>{u.role === 'admin' ? <span className="role-chip">admin</span> : (
                      <select aria-label={`Role for ${u.username}`} value={u.role} onChange={(e) => act(() => api(`/api/users/${u.id}/`, { method: 'PATCH', body: { role: e.target.value } }), `${u.username} is now ${e.target.value}.`)}>
                        <option value="technician">Technician</option><option value="auditor">Auditor</option></select>)}</td>
                    <td>{u.is_active ? 'Active' : 'Removed'}</td>
                    <td>
                      {u.role === 'admin' ? <span className="muted small">Protected</span> : <div className="row-actions">
                        {resetFor === u.id ? (
                          <span className="inline-form">
                            <input type="password" aria-label={`New password for ${u.username}`} value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" placeholder="New password" />
                            <button className="btn" onClick={async () => { if (await act(() => api(`/api/users/${u.id}/`, { method: 'PATCH', body: { password: newPw } }), `Password reset for ${u.username}.`)) { setResetFor(null); setNewPw(''); } }}>Save</button>
                            <button className="btn btn-quiet" onClick={() => { setResetFor(null); setNewPw(''); }}>Cancel</button>
                          </span>
                        ) : <button className="btn" onClick={() => { setResetFor(u.id); setNewPw(''); }}>Reset password</button>}
                        {u.is_active
                          ? <button className="btn btn-danger" onClick={() => { if (window.confirm(`Remove access for ${u.username}? They will be signed out.`)) act(() => api(`/api/users/${u.id}/`, { method: 'DELETE' }), `Access removed for ${u.username}.`); }}>Remove access</button>
                          : <button className="btn" onClick={() => act(() => api(`/api/users/${u.id}/`, { method: 'PATCH', body: { is_active: true } }), `Access restored for ${u.username}.`)}>Restore access</button>}
                      </div>}
                    </td>
                  </tr>))}
              </tbody>
            </table>
          </div>)}
      </div>
    </section>
  );
}
