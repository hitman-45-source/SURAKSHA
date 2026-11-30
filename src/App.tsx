import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAppStore } from '@/store/useAppStore';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { AuthorityLayout } from '@/components/layout/AuthorityLayout';
import { CitizenLayout } from '@/components/layout/CitizenLayout';
import { LandingPage } from '@/pages/LandingPage';
import { AuthorityAlertsPage } from '@/pages/authority/AuthorityAlertsPage';
import { AuthorityAllocationPage } from '@/pages/authority/AuthorityAllocationPage';
import { AuthorityCapacityPage } from '@/pages/authority/AuthorityCapacityPage';
import { AuthorityCommandMapPage } from '@/pages/authority/AuthorityCommandMapPage';
import { AuthorityEvacuationPage } from '@/pages/authority/AuthorityEvacuationPage';
import { AuthorityPriorityPage } from '@/pages/authority/AuthorityPriorityPage';
import { AuthorityRehabPage } from '@/pages/authority/AuthorityRehabPage';
import { AuthorityReportsPage } from '@/pages/authority/AuthorityReportsPage';
import { AuthorityResourcesPage } from '@/pages/authority/AuthorityResourcesPage';
import { AuthoritySimulatorPage } from '@/pages/authority/AuthoritySimulatorPage';
import { CitizenAlertsPage } from '@/pages/citizen/CitizenAlertsPage';
import { CitizenKitPage } from '@/pages/citizen/CitizenKitPage';
import { CitizenRiskPage } from '@/pages/citizen/CitizenRiskPage';
import { CitizenSheltersPage } from '@/pages/citizen/CitizenSheltersPage';
import { CitizenSosPage } from '@/pages/citizen/CitizenSosPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function GlobalRuntimeSync() {
  const theme = useAppStore((s) => s.theme);
  const setOffline = useAppStore((s) => s.setOffline);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    setOffline(!navigator.onLine);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [setOffline]);

  return null;
}

export function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          <GlobalRuntimeSync />
          <BrowserRouter>
            <ErrorBoundary>
              <Routes>
                <Route path="/" element={<LandingPage />} />

                {/* Citizen Mobile-First Portal */}
                <Route path="/citizen" element={<CitizenLayout />}>
                  <Route index element={<CitizenRiskPage />} />
                  <Route path="alerts" element={<CitizenAlertsPage />} />
                  <Route path="shelters" element={<CitizenSheltersPage />} />
                  <Route path="sos" element={<CitizenSosPage />} />
                  <Route path="kit" element={<CitizenKitPage />} />
                </Route>

                {/* Authority Desktop-First Command Portal */}
                <Route path="/authority" element={<AuthorityLayout />}>
                  <Route index element={<AuthorityCommandMapPage />} />
                  <Route path="priority" element={<AuthorityPriorityPage />} />
                  <Route path="capacity" element={<AuthorityCapacityPage />} />
                  <Route path="allocation" element={<AuthorityAllocationPage />} />
                  <Route path="evacuation" element={<AuthorityEvacuationPage />} />
                  <Route path="simulator" element={<AuthoritySimulatorPage />} />
                  <Route path="alerts" element={<AuthorityAlertsPage />} />
                  <Route path="resources" element={<AuthorityResourcesPage />} />
                  <Route path="rehab" element={<AuthorityRehabPage />} />
                  <Route path="reports" element={<AuthorityReportsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </ErrorBoundary>
          </BrowserRouter>
        </QueryClientProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}

export default App;
