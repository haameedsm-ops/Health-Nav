import { lazy, Suspense } from 'react';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';

const PlatformDashboardPage = lazy(() => import('./PlatformDashboardLivePage'));
const PlatformHospitalDirectoryPage = lazy(() => import('./PlatformHospitalDirectoryLivePage'));
const PlatformDoctorVerificationsPage = lazy(() => import('./PlatformDoctorVerificationsPage'));
const PlatformDoctorDirectoryDisputesPage = lazy(() => import('./PlatformDoctorDirectoryDisputesPage'));

export function PlatformDashboardRoute() {
  return (
    <Suspense fallback={<HealthNavInlineLoader label="Loading platform dashboard…" />}>
      <PlatformDashboardPage />
    </Suspense>
  );
}

export function PlatformHospitalDirectoryRoute() {
  return (
    <Suspense fallback={<HealthNavInlineLoader label="Loading hospitals…" />}>
      <PlatformHospitalDirectoryPage />
    </Suspense>
  );
}

export function PlatformHospitalApprovalsRoute() {
  return (
    <Suspense fallback={<HealthNavInlineLoader label="Loading hospital approvals…" />}>
      <PlatformHospitalDirectoryPage approvalsOnly />
    </Suspense>
  );
}

export function PlatformDoctorVerificationsRoute() {
  return (
    <Suspense fallback={<HealthNavInlineLoader label="Loading professional verifications…" />}>
      <PlatformDoctorVerificationsPage />
    </Suspense>
  );
}

export function PlatformDoctorDirectoryDisputesRoute() {
  return (
    <Suspense fallback={<HealthNavInlineLoader label="Loading doctor directory disputes…" />}>
      <PlatformDoctorDirectoryDisputesPage />
    </Suspense>
  );
}
