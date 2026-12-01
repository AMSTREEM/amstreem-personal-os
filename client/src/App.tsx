import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './lib/api';
import { useAuth } from './auth/AuthProvider';
import { AuthPage } from './components/AuthPage';
import { AppShell } from './components/AppShell';
import { AtlasOSFrame } from './v2/AtlasOSFrame';
import { TodayCanvas } from './v2/TodayCanvas';
import { FocusCockpit } from './v2/FocusCockpit';
import { HorizonConstellation } from './v2/HorizonConstellation';
import { SecondBrainVault } from './v2/SecondBrainVault';
import './styles/atlas-v2.css';









import { PasswordRecoveryPage } from './pages/PasswordRecoveryPage';
import { SignupThankYouPage } from './components/SignupThankYouPage';

const TodayPage = lazy(() => import('./pages/TodayPage').then(module => ({ default: module.TodayPage })));
const GoalsPage = lazy(() => import('./pages/GoalsPage').then(module => ({ default: module.GoalsPage })));
const FocusWorkspace = lazy(() => import('./components/FocusWorkspace').then(module => ({ default: module.FocusWorkspace })));
const QuranPage = lazy(() => import('./pages/QuranPage').then(module => ({ default: module.QuranPage })));
const SecondBrainPage = lazy(() => import('./pages/SecondBrainPage').then(module => ({ default: module.SecondBrainPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(module => ({ default: module.SettingsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then(module => ({ default: module.AdminPage })));


function QuranRoute() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Record<string,string>>('/settings') });
  const setting = settings.data?.religion || settings.data?.faith_tradition || 'none';
  const normalizedReligion = setting.toLowerCase();
  const religion = ['general','prefer_not_to_say','other','none','secular'].includes(normalizedReligion) ? 'none' : normalizedReligion;
  if (settings.isLoading) return <div className="app-loading app-loading--skeleton" aria-label="Loading account settings"/>;
  return religion === 'islam' ? <QuranPage/> : <Navigate to="/residence" replace/>;
}

function LegacyRedirect({ to }: { to: string }) {
  const location = useLocation();
  const [pathname, targetSearch = ''] = to.split('?');
  const query = new URLSearchParams(targetSearch);
  new URLSearchParams(location.search).forEach((value, key) => query.set(key, value));
  const search = query.toString();
  return <Navigate to={{ pathname, search: search ? '?' + search : '', hash: location.hash }} replace />;
}

export function App() {
  const { session, role, loading, signupConfirmationPending, continueAfterSignup } = useAuth();
  const queryClient = useQueryClient();
  useEffect(() => { queryClient.clear(); }, [session?.user.id, queryClient]);
  if (loading) return <div className="app-loading app-loading--skeleton"><img className="brand-symbol" src="/assets/brand/amstreem-symbol.svg" alt="" /><div className="atlas-skeleton-block"/><div className="atlas-skeleton-block atlas-skeleton-block--short"/><div className="atlas-skeleton-block atlas-skeleton-block--wide"/></div>;
  const hashType = new URLSearchParams(window.location.hash.slice(1)).get('type');
  const queryType = new URLSearchParams(window.location.search).get('type');
  if (hashType === 'recovery' || queryType === 'recovery') return <PasswordRecoveryPage />;
  if (!session) return <AuthPage />;
  if (signupConfirmationPending) return <SignupThankYouPage onContinue={continueAfterSignup} />;
  return <Suspense fallback={<div className="app-loading app-loading--skeleton"><img className="brand-symbol" src="/assets/brand/amstreem-symbol.svg" alt="" /><div className="atlas-skeleton-block"/><div className="atlas-skeleton-block atlas-skeleton-block--short"/><div className="atlas-skeleton-block atlas-skeleton-block--wide"/></div>}><Routes>
    <Route element={<AtlasOSFrame />}>
      <Route index element={<Navigate to="/residence" replace />} />
      <Route path="/residence" element={<TodayCanvas />} />
      <Route path="/focus" element={<FocusCockpit />} />
      <Route path="/goals" element={<HorizonConstellation />} />
      <Route path="/learning-library" element={<SecondBrainVault />} />
    </Route>
    <Route element={<AppShell />}>
      <Route path="/quran" element={<QuranRoute />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/admin" element={role === "admin" ? <AdminPage /> : <Navigate to="/residence" replace />} />
      <Route path="/home" element={<LegacyRedirect to="/residence" />} />
      <Route path="/today" element={<LegacyRedirect to="/residence" />} />
      <Route path="/values" element={<LegacyRedirect to="/residence" />} />
      <Route path="/actions" element={<LegacyRedirect to="/focus" />} />
      <Route path="/habits" element={<LegacyRedirect to="/learning-library?tab=telemetry" />} />
      <Route path="/execution" element={<LegacyRedirect to="/focus" />} />
      <Route path="/calendar" element={<LegacyRedirect to="/goals?view=calendar" />} />
      <Route path="/growth" element={<LegacyRedirect to="/learning-library" />} />
      <Route path="/reviews-insights" element={<LegacyRedirect to="/learning-library" />} />
      <Route path="/insights" element={<LegacyRedirect to="/learning-library" />} />
      <Route path="/reviews" element={<LegacyRedirect to="/learning-library" />} />
      <Route path="/rituals" element={<LegacyRedirect to="/residence" />} />
      <Route path="/self-control" element={<LegacyRedirect to="/learning-library?tab=telemetry" />} />
      <Route path="/projects" element={<LegacyRedirect to="/goals" />} />
      <Route path="/tasks" element={<LegacyRedirect to="/residence" />} />
      <Route path="/learning" element={<LegacyRedirect to="/learning-library" />} />
      <Route path="/library" element={<LegacyRedirect to="/learning-library?tab=library" />} />
      <Route path="/notes" element={<LegacyRedirect to="/learning-library?tab=notes" />} />
      <Route path="/reading-items" element={<LegacyRedirect to="/learning-library?tab=library" />} />
      <Route path="*" element={<Navigate to="/residence" replace />} />
    </Route>
  </Routes></Suspense>;
}