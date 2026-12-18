import { lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useApp } from './context/AppContext';
import { BootSplash, LoadingScreen } from './pages/LoadingScreen';
import { Login, PendingApproval } from './pages/Login';

// Route-level code splitting keeps the first paint light on every page.
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const Tasks = lazy(() => import('./pages/Tasks').then((m) => ({ default: m.Tasks })));
const CalendarPage = lazy(() => import('./pages/Calendar').then((m) => ({ default: m.CalendarPage })));
const Finance = lazy(() => import('./pages/Finance').then((m) => ({ default: m.Finance })));
const Crm = lazy(() => import('./pages/Crm').then((m) => ({ default: m.Crm })));
const Clients = lazy(() => import('./pages/Clients').then((m) => ({ default: m.Clients })));
const Chat = lazy(() => import('./pages/Chat').then((m) => ({ default: m.Chat })));
const UsersPage = lazy(() => import('./pages/Users').then((m) => ({ default: m.UsersPage })));
const Ai = lazy(() => import('./pages/Ai').then((m) => ({ default: m.Ai })));
const AiConnect = lazy(() => import('./pages/AiConnect').then((m) => ({ default: m.AiConnect })));
const Profile = lazy(() => import('./pages/Profile').then((m) => ({ default: m.Profile })));
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })));

export function App() {
  const { stage, finishLoading } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  // When the session ends, bring the URL back to the login root.
  useEffect(() => {
    if (stage === 'login' && location.pathname !== '/') {
      navigate('/', { replace: true });
    }
  }, [stage, location.pathname, navigate]);

  if (stage === 'boot') return <BootSplash />;
  if (stage === 'login') return <Login />;
  if (stage === 'pending') return <PendingApproval />;
  if (stage === 'loading') return <LoadingScreen onDone={finishLoading} />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/inicio" replace />} />
        <Route path="/inicio" element={<Dashboard />} />
        <Route path="/tarefas" element={<Tasks />} />
        <Route path="/agenda" element={<CalendarPage />} />
        <Route path="/financeiro" element={<Finance />} />
        <Route path="/crm" element={<Crm />} />
        <Route path="/marketing" element={<Navigate to="/crm" replace />} />
        <Route path="/clientes" element={<Clients />} />
        <Route path="/chat" element={<Chat />} />
        <Route path="/usuarios" element={<UsersPage />} />
        <Route path="/ia" element={<Ai />} />
        <Route path="/ia/conectar" element={<AiConnect />} />
        <Route path="/perfil" element={<Profile />} />
        <Route path="/configuracoes" element={<Settings />} />
        <Route path="*" element={<Navigate to="/inicio" replace />} />
      </Route>
    </Routes>
  );
}
