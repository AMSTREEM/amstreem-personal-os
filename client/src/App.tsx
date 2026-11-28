import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from './auth/AuthProvider';
import { QuranBoundary } from './components/QuranBoundary';
const V2Shell = lazy(() => import('./components/V2Shell').then(module => ({ default: module.V2Shell })));
const DesignGallery = lazy(() => import('./design/DesignGallery').then(module => ({ default: module.DesignGallery })));
const AuthPage = lazy(() => import('./components/AuthPage').then(module => ({ default: module.AuthPage })));
const SignupThankYouPage = lazy(() => import('./components/SignupThankYouPage').then(module => ({ default: module.SignupThankYouPage })));

const AppShell = lazy(() => import('./components/AppShell').then(module => ({ default: module.AppShell })));
const TodayPage = lazy(() => import('./pages/TodayPage').then(module => ({ default: module.TodayPage })));
const GravityWellPage = lazy(() => import('./pages/GravityWellPage').then(module => ({ default: module.GravityWellPage })));
const GoalsPage = lazy(() => import('./pages/GoalsPage').then(module => ({ default: module.GoalsPage })));
const FocusWorkspace = lazy(() => import('./components/FocusWorkspace').then(module => ({ default: module.FocusWorkspace })));
const StreamPage = lazy(() => import('./pages/StreamPage').then(module => ({ default: module.StreamPage })));
const AirlockPage = lazy(() => import('./modules/airlock/AirlockPage').then(module => ({ default: module.AirlockPage })));
const MyWorldPage = lazy(() => import('./modules/my-world/MyWorldPage').then(module => ({ default: module.MyWorldPage })));
const IntelligencePage = lazy(() => import('./modules/intelligence/IntelligencePage').then(module => ({ default: module.IntelligencePage })));
const HabitsInsightsPage = lazy(() => import('./modules/habits/HabitsInsightsPage').then(module => ({ default: module.HabitsPage })));
const ObservedInsightsPage = lazy(() => import('./modules/habits/HabitsInsightsPage').then(module => ({ default: module.InsightsPage })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then(module => ({ default: module.CalendarPage })));
const ValuesPage = lazy(() => import('./pages/ValuesPage').then(module => ({ default: module.ValuesPage })));
const QuranPage = lazy(() => import('./pages/QuranPage').then(module => ({ default: module.QuranPage })));
const HabitsSelfControlView = lazy(() => import('./pages/ConsolidatedViews').then(module => ({ default: module.HabitsSelfControlView })));
const LearningLibraryView = lazy(() => import('./pages/ConsolidatedViews').then(module => ({ default: module.LearningLibraryView })));
const ReviewsInsightsView = lazy(() => import('./pages/ConsolidatedViews').then(module => ({ default: module.ReviewsInsightsView })));
const LatticeCanvas = lazy(() => import('./modules/lattice/LatticeCanvas').then(module => ({ default: module.LatticeCanvas })));
const LatticePerformanceHarness = lazy(() => import('./modules/lattice/LatticeCanvas').then(module => ({ default: module.LatticePerformanceHarness })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(module => ({ default: module.SettingsPage })));
const HistoryPage = lazy(() => import('./pages/HistoryPage').then(module => ({ default: module.HistoryPage })));
const AdminPage = lazy(() => import('./pages/AdminPage').then(module => ({ default: module.AdminPage })));
const PasswordRecoveryPage = lazy(() => import('./pages/PasswordRecoveryPage').then(module => ({ default: module.PasswordRecoveryPage })));

function RouteLoading() {
  return <div className="app-loading app-loading--skeleton" role="status" aria-label="Loading Atlas module">
    <img className="brand-symbol" src="/assets/brand/amstreem-symbol.svg" alt="" />
    <div className="atlas-skeleton-block"/>
    <div className="atlas-skeleton-block atlas-skeleton-block--short"/>
    <div className="atlas-skeleton-block atlas-skeleton-block--wide"/>
  </div>;
}

function LegacyRedirect({ to }: { to: string }) {
  const location = useLocation();
  return <Navigate to={{ pathname: to, search: location.search, hash: location.hash }} replace />;
}

export function App() {
  const { session, role, loading, signupConfirmationPending, continueAfterSignup } = useAuth();
  const queryClient = useQueryClient();
  useEffect(() => { queryClient.clear(); }, [session?.user.id, queryClient]);
  // The design gallery is intentionally public only on the local Vite dev server.
  if (import.meta.env.DEV && window.location.pathname === '/dev/gallery') return <Suspense fallback={<RouteLoading />}><DesignGallery /></Suspense>;
  if (import.meta.env.DEV && window.location.pathname === '/dev/lattice-perf') return <Suspense fallback={<RouteLoading />}><LatticePerformanceHarness /></Suspense>;
  if (loading) return <RouteLoading />;
  const hashType = new URLSearchParams(window.location.hash.slice(1)).get('type');
  const queryType = new URLSearchParams(window.location.search).get('type');
  if (hashType === 'recovery' || queryType === 'recovery') return <Suspense fallback={<RouteLoading />}><PasswordRecoveryPage /></Suspense>;
  if (!session) return <Suspense fallback={<RouteLoading />}><AuthPage /></Suspense>;
  if (signupConfirmationPending) return <Suspense fallback={<RouteLoading />}><SignupThankYouPage onContinue={continueAfterSignup} /></Suspense>;
  const queryRequestsV2 = new URLSearchParams(window.location.search).get('ui_v2') === '1';
  if (queryRequestsV2) { try { sessionStorage.setItem('ui_v2', '1'); } catch {} }
  let v2Enabled = import.meta.env.VITE_UI_V2 === 'true' || queryRequestsV2;
  try { v2Enabled = v2Enabled || sessionStorage.getItem('ui_v2') === '1' || localStorage.getItem('ui_v2') === 'true'; } catch {}
  return <Suspense fallback={<RouteLoading />}>
    <Routes>
      {v2Enabled && <Route path="/v2" element={<V2Shell />}>
        <Route index element={<Navigate to="today" replace />} />
        <Route path="today" element={<GravityWellPage />} />
        <Route path="lattice" element={<LatticeCanvas />} />
        <Route path="intelligence" element={<IntelligencePage />} />
        <Route path="plan" element={<StreamPage />} />
        <Route path="airlock" element={<AirlockPage />} />
        <Route path="my-world" element={<MyWorldPage />} />
        <Route path="habits" element={<HabitsInsightsPage />} />
        <Route path="insights" element={<ObservedInsightsPage />} />
        <Route path="learning" element={<LearningLibraryView />} />
        <Route path="growth" element={<ReviewsInsightsView />} />
        <Route path="values" element={<ValuesPage />} />
      </Route>}
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/residence" replace />} />
        {/* Canonical module destinations */}
        <Route path="/dev/gallery" element={<DesignGallery />} />
        <Route path="/residence" element={<TodayPage />} />
        <Route path="/home" element={<LegacyRedirect to="/residence" />} />
        <Route path="/today" element={<LegacyRedirect to="/residence" />} />
        <Route path="/values" element={<ValuesPage />} />
        <Route path="/quran" element={<QuranBoundary><QuranPage /></QuranBoundary>} />
        <Route path="/habits" element={<HabitsSelfControlView />} />
        <Route path="/actions" element={<FocusWorkspace />} />
        <Route path="/execution" element={<LegacyRedirect to="/actions" />} />
        <Route path="/focus" element={<FocusWorkspace />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/learning-library" element={<LearningLibraryView />} />
        <Route path="/growth" element={<ReviewsInsightsView />} />
        <Route path="/reviews-insights" element={<LegacyRedirect to="/growth" />} />
        {/* Legacy bookmarks and deep links remain valid and preserve query/hash context. */}
        <Route path="/insights" element={<LegacyRedirect to="/growth" />} />
        <Route path="/reviews" element={<LegacyRedirect to="/growth" />} />
        <Route path="/rituals" element={<LegacyRedirect to="/habits" />} />
        <Route path="/self-control" element={<LegacyRedirect to="/habits" />} />
        <Route path="/projects" element={<LegacyRedirect to="/goals" />} />
        <Route path="/tasks" element={<LegacyRedirect to="/actions" />} />
        <Route path="/learning" element={<LegacyRedirect to="/goals" />} />
        <Route path="/library" element={<LegacyRedirect to="/learning-library" />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/admin" element={role === "admin" ? <AdminPage /> : <Navigate to="/today" replace />} />
        <Route path="*" element={<Navigate to="/today" replace />} />
      </Route>
    </Routes>
  </Suspense>;
}
