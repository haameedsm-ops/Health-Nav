import { lazy, Suspense } from 'react';

const HospitalDiagnosticsPage = lazy(() => import('./HospitalDiagnosticsPage'));

export default function DiagnosticsRoute() {
  return (
    <Suspense fallback={<p role="status">Loading diagnostics management…</p>}>
      <HospitalDiagnosticsPage />
    </Suspense>
  );
}
