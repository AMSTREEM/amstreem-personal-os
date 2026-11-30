import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './lib/api';
import { useAuth } from './auth/AuthProvider';
import { AuthPage } from './components/AuthPage';
import { AppShell } from './components/AppShell';









import { PasswordRecoveryPage } from './pages/PasswordRecoveryPage';
import { SignupThankYouPage } from './components/SignupThankYouPage';

const TodayPage = lazy(() => import('./pages/TodayPage').then(module => ({ default: module.TodayPage })));
const GoalsPage = lazy(() => import('./pages/GoalsPage').then(module => ({ default: module.GoalsPage })));
const FocusWorkspace = lazy(() => import('./components/FocusWorkspace').then(module => ({ default: module.FocusWorkspace })));
const ValuesPage = lazy(() => import('./pages/ValuesPage').then(module => ({ default: module.ValuesPage })));
const QuranPage = lazy(() => import('./pages/QuranPage').then(module => ({ default: module.QuranPage })));
const ReviewsInsightsView = lazy(() => import('./pages/ConsolidatedViews').then(module => ({ default: module.ReviewsInsightsView })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(module => ({ default: module.SettingsPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then(module => ({ default: module.AdminPage })));


function QuranRoute() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Record<string,string>>('/settings') });
  const setting = settings.data?.religion || settings.data?.faith_tradition || 'none';
  const normalizedReligion = setting.toLowerCase();
  const religion = ['general','prefer_not_to_say','other','none','secular'].includes(normalizedReligion) ? 'none' : normalizedReligion;
  if (settings.isLoading) return <div className="app-loading app-loading--skeleton" aria-label="Loading account settings"/>;
  return religion === 'islam' ? <QuranPage/> : <Navigate to="/values" replace/>;
}

function LegacyRedirect({ to }: { to: string }) {
  const location = useLocation();
  return <Navigate to={{ pathname: to, search: location.search, hash: location.hash }} replace />;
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
    <Route element={<AppShell />}>
      <Route index element={<Navigate to="/residence" replace />} />
      {/* Canonical eight-view destinations */}
      <Route path="/residence" element={<TodayPage />} />
      <Route path="/home" element={<LegacyRedirect to="/residence" />} />
      <Route path="/today" element={<LegacyRedirect to="/residence" />} />
      <Route path="/values" element={<ValuesPage />} />
      <Route path="/quran" element={<QuranRoute />} />
      <Route path="/actions" element={<LegacyRedirect to="/focus" />} />
      <Route path="/habits" element={<LegacyRedirect to="/values" />} />
      <Route path="/execution" element={<LegacyRedirect to="/focus" />} />
      <Route path="/focus" element={<FocusWorkspace />} />
      <Route path="/calendar" element={<LegacyRedirect to="/goals" />} />
      <Route path="/goals" element={<GoalsPage />} />
      <Route path="/learning-library" element={<LegacyRedirect to="/values" />} />
      <Route path="/growth" element={<ReviewsInsightsView />} />
      <Route path="/reviews-insights" element={<LegacyRedirect to="/growth" />} />
      {/* Legacy bookmarks and deep links remain valid and preserve query/hash context. */}
      <Route path="/insights" element={<LegacyRedirect to="/growth" />} />
      <Route path="/reviews" element={<LegacyRedirect to="/growth" />} />
      <Route path="/rituals" element={<LegacyRedirect to="/values" />} />
      <Route path="/self-control" element={<LegacyRedirect to="/values" />} />
      <Route path="/projects" element={<LegacyRedirect to="/goals" />} />
      <Route path="/tasks" element={<LegacyRedirect to="/focus" />} />
      <Route path="/learning" element={<LegacyRedirect to="/goals" />} />
      <Route path="/library" element={<LegacyRedirect to="/values" />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/admin" element={role === "admin" ? <AdminPage /> : <Navigate to="/today" replace />} />
      <Route path="*" element={<Navigate to="/today" replace />} />
    </Route>
  </Routes></Suspense>;
}