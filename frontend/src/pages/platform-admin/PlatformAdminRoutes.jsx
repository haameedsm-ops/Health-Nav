import { lazy, Suspense } from 'react';

const PlatformDashboardPage = lazy(() => import('./PlatformDashboardLivePage'));
const PlatformHospitalDirectoryPage = lazy(() => import('./PlatformHospitalDirectoryLivePage'));
const PlatformDoctorVerificationsPage = lazy(() => import('./PlatformDoctorVerificationsPage'));

export function PlatformDashboardRoute() {
  return (
    <Suspense fallback={<p role="status">Loading platform dashboard…</p>}>
      <PlatformDashboardPage />
    </Suspense>
  );
}

export function PlatformHospitalDirectoryRoute() {
  return (
    <Suspense fallback={<p role="status">Loading hospitals…</p>}>
      <PlatformHospitalDirectoryPage />
    </Suspense>
  );
}

export function PlatformHospitalApprovalsRoute() {
  return (
    <Suspense fallback={<p role="status">Loading hospital approvals…</p>}>
      <PlatformHospitalDirectoryPage approvalsOnly />
    </Suspense>
  );
}

export function PlatformDoctorVerificationsRoute() {
  return (
    <Suspense fallback={<p role="status">Loading professional verifications…</p>}>
      <PlatformDoctorVerificationsPage />
    </Suspense>
  );
}
