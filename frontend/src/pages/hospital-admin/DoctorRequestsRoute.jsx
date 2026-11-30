import { lazy, Suspense } from 'react';

const HospitalDoctorRequestsPage = lazy(() => import('./HospitalDoctorRequestsPage'));

export default function DoctorRequestsRoute() {
  return (
    <Suspense fallback={<p role="status">Loading doctor requests…</p>}>
      <HospitalDoctorRequestsPage />
    </Suspense>
  );
}
