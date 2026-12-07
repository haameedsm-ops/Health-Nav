import { lazy, Suspense } from 'react';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';

const HospitalDiagnosticsPage = lazy(() => import('./HospitalDiagnosticsPage'));

export default function DiagnosticsRoute() {
  return (
    <Suspense fallback={<HealthNavInlineLoader label="Loading diagnostics management…" />}>
      <HospitalDiagnosticsPage />
    </Suspense>
  );
}
