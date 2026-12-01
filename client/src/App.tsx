import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './lib/api';
import { useAuth } from './auth/AuthProvider';
import { AuthPage } from './components/AuthPage';
import { PasswordRecoveryPage } from './pages/PasswordRecoveryPage';
import { SignupThankYouPage } from './components/SignupThankYouPage';
import { AtlasShellV3 } from './os/AtlasShellV3';
import { CommandPage, DatabasePage, HabitsSpendPage, BrainStudyPage, EvolutionPage } from './os/WorkspacePages';
import { FocusCockpit } from './v2/FocusCockpit';
import { HorizonConstellation } from './v2/HorizonConstellation';

const QuranPage = lazy(() => import('./pages/QuranPage').then(module => ({ default: module.QuranPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(module => ({ default: module.SettingsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then(module => ({ default: module.AdminPage })));

function QuranRoute() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Record<string,string>>('/settings') });
  const setting = settings.data?.religion || settings.data?.faith_tradition || 'none';
  const normalizedReligion = setting.toLowerCase();
  const religion = ['general','prefer_not_to_say','other','none','secular'].includes(normalizedReligion) ? 'none' : normalizedReligion;
  if (settings.isLoading) return <div className="app-loading" aria-label="Loading account settings"/>;
  return religion === 'islam' ? <QuranPage/> : <Navigate to="/residence" replace/>;
}
function LegacyRedirect({ to }: { to: string }) {
  const location = useLocation();
  const [pathname, targetSearch = ''] = to.split('?');
  const query = new URLSearchParams(targetSearch);
  new URLSearchParams(location.search).forEach((value, key) => query.set(key, value));
  const search = query.toString();
  return <Navigate to={{ pathname, search: search ? '?' + search : '', hash: location.hash }} replace/>;
}
export function App() {
  const { session, role, loading, signupConfirmationPending, continueAfterSignup } = useAuth();
  const queryClient = useQueryClient();
  useEffect(() => { queryClient.clear(); }, [session?.user.id, queryClient]);
  if (loading) return <div className="app-loading"><img className="brand-symbol" src="/assets/brand/amstreem-symbol.svg" alt=""/><span>Opening your private workspace…</span></div>;
  const hashType = new URLSearchParams(window.location.hash.slice(1)).get('type');
  const queryType = new URLSearchParams(window.location.search).get('type');
  if (hashType === 'recovery' || queryType === 'recovery') return <PasswordRecoveryPage/>;
  if (!session) return <AuthPage/>;
  if (signupConfirmationPending) return <SignupThankYouPage onContinue={continueAfterSignup}/>;
  return <Suspense fallback={<div className="app-loading"><img className="brand-symbol" src="/assets/brand/amstreem-symbol.svg" alt=""/><span>Loading Atlas…</span></div>}>
    <Routes>
      <Route element={<AtlasShellV3/>}>
        <Route index element={<Navigate to="/residence" replace/>}/>
        <Route path="/residence" element={<CommandPage/>}/>
        <Route path="/database" element={<DatabasePage/>}/>
        <Route path="/habits-spend" element={<HabitsSpendPage/>}/>
        <Route path="/brain-study" element={<BrainStudyPage/>}/>
        <Route path="/evolution" element={<EvolutionPage/>}/>
        <Route path="/focus" element={<FocusCockpit />}/>
        <Route path="/goals" element={<HorizonConstellation/>}/>
        <Route path="/quran" element={<QuranRoute />}/>
        <Route path="/settings" element={<SettingsPage/>}/>
        <Route path="/admin" element={role === 'admin' ? <AdminPage/> : <Navigate to="/residence" replace/>}/>
        <Route path="/home" element={<LegacyRedirect to="/residence"/>}/>
        <Route path="/today" element={<LegacyRedirect to="/residence"/>}/>
        <Route path="/calendar" element={<LegacyRedirect to="/database?view=calendar"/>}/>
        <Route path="/tasks" element={<LegacyRedirect to="/database"/>}/>
        <Route path="/projects" element={<LegacyRedirect to="/database"/>}/>
        <Route path="/habits" element={<LegacyRedirect to="/habits-spend"/>}/>
        <Route path="/self-control" element={<LegacyRedirect to="/habits-spend"/>}/>
        <Route path="/expenses" element={<LegacyRedirect to="/habits-spend"/>}/>
        <Route path="/learning" element={<LegacyRedirect to="/brain-study"/>}/>
        <Route path="/learning-library" element={<LegacyRedirect to="/brain-study"/>}/>
        <Route path="/library" element={<LegacyRedirect to="/brain-study"/>}/>
        <Route path="/notes" element={<LegacyRedirect to="/brain-study"/>}/>
        <Route path="/reading-items" element={<LegacyRedirect to="/brain-study"/>}/>
        <Route path="/growth" element={<LegacyRedirect to="/evolution"/>}/>
        <Route path="/reviews-insights" element={<LegacyRedirect to="/evolution"/>}/>
        <Route path="/insights" element={<LegacyRedirect to="/evolution"/>}/>
        <Route path="/reviews" element={<LegacyRedirect to="/evolution"/>}/>
        <Route path="/values" element={<LegacyRedirect to="/residence"/>}/>
        <Route path="/actions" element={<LegacyRedirect to="/focus"/>}/>
        <Route path="/execution" element={<LegacyRedirect to="/focus"/>}/>
        <Route path="/rituals" element={<LegacyRedirect to="/residence"/>}/>
        <Route path="*" element={<Navigate to="/residence" replace/>}/>
      </Route>
    </Routes>
  </Suspense>;
}
