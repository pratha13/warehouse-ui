import { FormEvent, useState } from 'react';
import { ApiError } from '../api';
import { useAuth } from '../auth';

export default function LoginPage() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await login(username.trim(), password); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Sign-in failed.'); }
    finally { setBusy(false); }
  }

  return (
    <main className="login">
      <form className="panel login-card" onSubmit={submit} aria-labelledby="login-title">
        <h1 id="login-title">Warehouse Console</h1>
        <p className="muted">Sign in to view the floor and run stock operations.</p>
        <label>Username
          <input name="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
        </label>
        <label>Password
          <input name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="form-error" role="alert" data-testid="login-error">{error}</p>}
        <button className="btn btn-primary" disabled={busy || !username || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
