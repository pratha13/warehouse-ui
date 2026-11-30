import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { ToastProvider } from './components/Toast';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import MapPage from './pages/MapPage';
import ShuttlePage from './pages/ShuttlePage';
import UsersPage from './pages/UsersPage';

export default function App() {
  const { user, loading, logout, can } = useAuth();
  if (loading) return <div className="center-msg">Loading…</div>;
  if (!user) return <ToastProvider><LoginPage /></ToastProvider>;

  const guard = (allowed: boolean, el: JSX.Element) => (allowed ? el : <Navigate to="/" replace />);
  return (
    <ToastProvider>
      <header className="topbar">
        <div className="brand">Warehouse Console</div>
        <nav aria-label="Main" className="nav">
          <NavLink to="/" end>Map</NavLink>
          <NavLink to="/shuttle">Shuttle</NavLink>
          {can.dashboard && <NavLink to="/dashboard">Dashboard</NavLink>}
          {can.users && <NavLink to="/users">Users</NavLink>}
        </nav>
        <div className="whoami">
          <span data-testid="whoami"><strong>{user.username}</strong> <span className="role-chip" data-testid="role">{user.role}</span></span>
          <button className="btn btn-quiet" onClick={logout}>Sign out</button>
        </div>
      </header>
      <main className="page">
        <Routes>
          <Route path="/" element={<MapPage />} />
          <Route path="/shuttle" element={<ShuttlePage />} />
          <Route path="/dashboard" element={guard(can.dashboard, <DashboardPage />)} />
          <Route path="/users" element={guard(can.users, <UsersPage />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </ToastProvider>
  );
}
