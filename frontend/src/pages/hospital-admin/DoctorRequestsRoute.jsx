import { lazy, Suspense } from 'react';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';

const HospitalDoctorRequestsPage = lazy(() => import('./HospitalDoctorRequestsPage'));

export default function DoctorRequestsRoute() {
  return (
    <Suspense fallback={<HealthNavInlineLoader label="Loading doctor requests…" />}>
      <HospitalDoctorRequestsPage />
    </Suspense>
  );
}
