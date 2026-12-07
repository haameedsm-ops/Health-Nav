import { createBrowserRouter, Navigate } from 'react-router-dom';
import PlaceholderNotice from '../components/common/PlaceholderNotice';
import { GuestOnlyRoute, RequireAuthentication } from '../auth/RouteGuards';
import AuthLayout from '../layouts/AuthLayout';
import HospitalAdminLayout from '../layouts/HospitalAdminLayout';
import PlatformAdminLayout from '../layouts/PlatformAdminLayout';
import DoctorPortalLayout from '../layouts/DoctorPortalLayout';
import PublicLayout from '../layouts/PublicLayout';
import NotFoundPage from '../pages/NotFoundPage';
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import RegistrationChoicePage from '../pages/auth/RegistrationChoicePage';
import DoctorRegisterPage from '../pages/auth/DoctorRegisterPage';
import HospitalRegisterPage from '../pages/auth/HospitalRegisterPage';
import HospitalApplicationPage from '../pages/hospital-admin/HospitalApplicationPage';
import PasswordResetRequestPage from '../pages/auth/PasswordResetRequestPage';
import PasswordResetConfirmPage from '../pages/auth/PasswordResetConfirmPage';
import AccountActivationPage from '../pages/auth/AccountActivationPage';
import HospitalDashboardPage from '../pages/hospital-admin/DashboardPage';
import HospitalProfilePage from '../pages/hospital-admin/HospitalProfilePage';
import HospitalDoctorsPage from '../pages/hospital-admin/HospitalDoctorsPage';
import HospitalDepartmentsPage from '../pages/hospital-admin/HospitalDepartmentsPage';
import HospitalFacilitiesPage from '../pages/hospital-admin/HospitalFacilitiesPage';
import HospitalServicesPage from '../pages/hospital-admin/HospitalServicesPage';
import HospitalResourcePage from '../pages/hospital-admin/HospitalResourcePage';
import DoctorRequestsRoute from '../pages/hospital-admin/DoctorRequestsRoute';
import DiagnosticsRoute from '../pages/hospital-admin/DiagnosticsRoute';
import HomePage from '../pages/public/HomePage';
import HomeLandingRoute from '../pages/public/HomeLandingRoute';
import PatientDashboardPage from '../pages/patient/PatientDashboardPage';
import HospitalDetailsPage from '../pages/public/HospitalDetailsPage';
import SearchPage from '../pages/public/SearchPage';
import DoctorProfilePage from '../pages/public/DoctorProfilePage';
import DoctorsDirectoryPage from '../pages/public/DoctorsDirectoryPage';
import DepartmentsDirectoryPage from '../pages/public/DepartmentsDirectoryPage';
import PriceComparisonPage from '../pages/public/PriceComparisonPage';
import DoctorDashboardPage from '../pages/doctor/DoctorDashboardPage';
import DoctorPortalProfilePage from '../pages/doctor/DoctorProfilePage';
import DoctorAffiliationsPage from '../pages/doctor/DoctorAffiliationsPage';
import DoctorListingsPage from '../pages/doctor/DoctorListingsPage';
import DoctorVerificationPage from '../pages/doctor/DoctorVerificationPage';
import {
  PlatformDashboardRoute,
  PlatformDoctorDirectoryDisputesRoute,
  PlatformDoctorVerificationsRoute,
  PlatformHospitalApprovalsRoute,
  PlatformHospitalDirectoryRoute,
} from '../pages/platform-admin/PlatformAdminRoutes';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <HomeLandingRoute />,
  },
  {
    path: '/',
    element: <PublicLayout />,
    children: [
      { path: 'explore', element: <HomePage /> },
      { path: 'hospitals', element: <SearchPage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'hospitals/:id', element: <HospitalDetailsPage /> },
      { path: 'doctors', element: <DoctorsDirectoryPage /> },
      { path: 'doctors/:id', element: <DoctorProfilePage /> },
      { path: 'departments', element: <DepartmentsDirectoryPage /> },
      { path: 'compare', element: <PriceComparisonPage /> },
      { path: 'compare-prices', element: <PriceComparisonPage /> },
      {
        path: 'patient/dashboard',
        element: (
          <RequireAuthentication role="patient">
            <PatientDashboardPage />
          </RequireAuthentication>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <GuestOnlyRoute><LoginPage /></GuestOnlyRoute> },
      { path: '/register', element: <GuestOnlyRoute><RegistrationChoicePage /></GuestOnlyRoute> },
      { path: '/register/patient', element: <GuestOnlyRoute><RegisterPage /></GuestOnlyRoute> },
      { path: '/register/doctor', element: <GuestOnlyRoute><DoctorRegisterPage /></GuestOnlyRoute> },
      { path: '/password-reset', element: <GuestOnlyRoute><PasswordResetRequestPage /></GuestOnlyRoute> },
      { path: '/password-reset/confirm/:token', element: <PasswordResetConfirmPage /> },
      { path: '/activate-account/:token', element: <AccountActivationPage /> },
      { path: '/register/hospital', element: <HospitalRegisterPage /> },
      {
        path: '/hospital/application',
        element: <RequireAuthentication><HospitalApplicationPage /></RequireAuthentication>,
      },
    ],
  },
  {
    path: '/doctor',
    element: <RequireAuthentication role="doctor"><DoctorPortalLayout /></RequireAuthentication>,
    children: [
      { index: true, element: <Navigate to="/doctor/dashboard" replace /> },
      { path: 'dashboard', element: <DoctorDashboardPage /> },
      { path: 'verification', element: <DoctorVerificationPage /> },
      { path: 'profile', element: <DoctorPortalProfilePage /> },
      { path: 'affiliations', element: <DoctorAffiliationsPage /> },
      { path: 'listings', element: <DoctorListingsPage /> },
    ],
  },
  {
    path: '/hospital',
    element: <RequireAuthentication role="hospital_admin"><HospitalAdminLayout /></RequireAuthentication>,
    children: [
      { path: 'dashboard', element: <HospitalDashboardPage /> },
      { path: 'profile', element: <HospitalProfilePage /> },
      { path: 'doctors', element: <HospitalDoctorsPage /> },
      { path: 'departments', element: <HospitalDepartmentsPage /> },
      { path: 'facilities', element: <HospitalFacilitiesPage /> },
      { path: 'services', element: <HospitalServicesPage /> },
      { path: 'doctor-requests', element: <DoctorRequestsRoute /> },
      { path: 'requests', element: <Navigate to="/hospital/doctor-requests" replace /> },
      { path: 'diagnostics', element: <DiagnosticsRoute /> },
      {
        path: 'fees',
        element: (
          <HospitalResourcePage
            resource="services"
            categoryFilter="consultation"
            titleOverride="Consultation Fees"
            descriptionOverride="Manage consultation services and prices published by your hospital."
          />
        ),
      },
    ],
  },
  {
    path: '/platform',
    element: <RequireAuthentication role="platform_admin"><PlatformAdminLayout /></RequireAuthentication>,
    children: [
      { index: true, element: <Navigate to="/platform/dashboard" replace /> },
      { path: 'dashboard', element: <PlatformDashboardRoute /> },
      { path: 'hospitals', element: <PlatformHospitalDirectoryRoute /> },
      { path: 'hospital-approvals', element: <PlatformHospitalApprovalsRoute /> },
      { path: 'professional-verifications', element: <PlatformDoctorVerificationsRoute /> },
      { path: 'doctor-directory-disputes', element: <PlatformDoctorDirectoryDisputesRoute /> },
    ],
  },
  {
    path: '/admin',
    element: <RequireAuthentication role="platform_admin"><PlatformAdminLayout /></RequireAuthentication>,
    children: [
      { index: true, element: <Navigate to="/platform/dashboard" replace /> },
      { path: 'dashboard', element: <Navigate to="/platform/dashboard" replace /> },
      {
        path: 'hospitals',
        element: <Navigate to="/platform/hospitals" replace />,
      },
      {
        path: 'users',
        element: (
          <PlaceholderNotice
            title="User Management"
            description="View and manage platform user accounts and role assignments."
            routePath="/admin/users"
            portal="Platform Admin Portal"
          />
        ),
      },
    ],
  },
]);
