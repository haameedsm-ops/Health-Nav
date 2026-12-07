import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  Building2,
  ClipboardList,
  DollarSign,
  FlaskConical,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Bell,
  HandHeart,
  Stethoscope,
  X,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import useAuth from '../auth/useAuth';
import HospitalAdminProvider from '../context/HospitalAdminProvider';
import useHospitalAdmin from '../context/useHospitalAdmin';
import LogoutButton from '../components/auth/LogoutButton';
import HealthNavLogo from '../components/common/HealthNavLogo';
import {
  HOSPITAL_DOCTOR_REQUESTS_CHANGED_EVENT,
  listHospitalDoctorRequests,
} from '../services/hospitalService';
import { getApiErrorMessage } from '../services/apiErrors';
import './layouts.css';

const sidebarLinks = [
  { to: '/hospital/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/hospital/profile', label: 'Hospital Profile', icon: Building2 },
  { to: '/hospital/doctors', label: 'Doctors', icon: Stethoscope },
  { to: '/hospital/departments', label: 'Departments', icon: Layers },
  { to: '/hospital/facilities', label: 'Facilities', icon: Activity },
  { to: '/hospital/services', label: 'Consultation & Services', icon: HandHeart },
  { to: '/hospital/fees', label: 'Consultation Fees', icon: DollarSign },
  { to: '/hospital/diagnostics', label: 'Diagnostics', icon: FlaskConical },
  { to: '/hospital/doctor-requests', label: 'Doctor Registration Requests', icon: ClipboardList },
];

function HospitalSwitcher({ memberships }) {
  const { hospital, selectHospital } = useHospitalAdmin();
  return (
    <label className="hospital-admin-topbar__hospital-select">
      <span className="sr-only">Select hospital</span>
      <select
        value={hospital ? String(hospital.hospital_id) : ''}
        onChange={(event) => selectHospital(event.target.value)}
      >
        {memberships.map((membership) => (
          <option key={membership.hospital_id} value={membership.hospital_id}>
            {membership.hospital_name}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function HospitalAdminLayout() {
  const { user } = useAuth();
  return (
    <HospitalAdminProvider memberships={user?.hospital_memberships || []}>
      <HospitalAdminContent user={user} />
    </HospitalAdminProvider>
  );
}

function HospitalAdminContent({ user }) {
  const { hospital } = useHospitalAdmin();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(null);
  const [requestCountError, setRequestCountError] = useState('');
  const location = useLocation();
  const currentPage = sidebarLinks.find((item) => item.to === location.pathname);
  const pageTitle = currentPage?.label || 'Hospital Management Portal';
  const approvedMemberships = useMemo(
    () => (user?.hospital_memberships || []).filter(
      (membership) => membership.status === 'active' && membership.hospital_status === 'approved',
    ),
    [user],
  );
  const hospitalName = hospital?.hospital_name || 'Hospital Portal';
  const administratorName = user?.full_name || user?.email || 'Hospital administrator';

  useEffect(() => {
    const controller = new AbortController();
    const updatePendingRequests = async () => {
      if (!approvedMemberships.length) {
        setPendingRequestCount(0);
        setRequestCountError('');
        return;
      }
      try {
        const results = await Promise.all(approvedMemberships.map((membership) => (
          listHospitalDoctorRequests(
            membership.hospital_id,
            { status: 'pending', page_size: 1 },
            { signal: controller.signal },
          )
        )));
        if (!controller.signal.aborted) {
          setPendingRequestCount(results.reduce((total, result) => total + result.count, 0));
          setRequestCountError('');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setPendingRequestCount(null);
          setRequestCountError(getApiErrorMessage(error, 'Pending request count could not be loaded.'));
        }
      }
    };
    window.addEventListener(HOSPITAL_DOCTOR_REQUESTS_CHANGED_EVENT, updatePendingRequests);
    updatePendingRequests();
    return () => {
      controller.abort();
      window.removeEventListener(HOSPITAL_DOCTOR_REQUESTS_CHANGED_EVENT, updatePendingRequests);
    };
  }, [approvedMemberships]);

  return (
    <div className="admin-layout hospital-admin-layout">
      {sidebarOpen && (
        <button
          type="button"
          className="admin-backdrop hospital-admin-backdrop"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`admin-sidebar ${sidebarOpen ? 'admin-sidebar--open' : ''}`.trim()}
        aria-label="Hospital administrator sidebar"
      >
        <div className="admin-sidebar__brand">
          <Link to="/" className="admin-sidebar__brand-text">
            <HealthNavLogo variant="light" />
          </Link>
          <button
            type="button"
            className="admin-sidebar__close"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="hospital-admin-sidebar__identity">
          <span className="hospital-admin-sidebar__hospital">{hospitalName}</span>
        </div>
        <span className="admin-sidebar__portal-tag">Hospital Portal</span>

        <nav className="admin-sidebar__nav">
          {sidebarLinks.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `admin-sidebar__link ${
                  isActive ? 'admin-sidebar__link--active' : ''
                }`.trim()
              }
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar__footer">
          {hospital?.hospital_id ? (
            <Link to={`/hospitals/${hospital.hospital_id}`} className="hospital-admin-sidebar__public-link">
              View Public Portal
            </Link>
          ) : (
            <span className="hospital-admin-sidebar__public-link" aria-disabled="true">
              View Public Portal
            </span>
          )}
          <LogoutButton className="hospital-admin-sidebar__logout">
            <LogOut size={16} aria-hidden="true" />
            Logout
          </LogoutButton>
        </div>
      </aside>

      <div className="admin-main-wrap">
        <header className="admin-topbar">
          <div className="admin-topbar__left">
            <button
              type="button"
              className="admin-topbar__menu-btn"
              aria-label="Open sidebar"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="hospital-admin-topbar__heading">
              <span className="admin-topbar__title">{pageTitle}</span>
              {(user?.hospital_memberships || []).filter(
                (membership) => membership.status === 'active',
              ).length > 1 ? (
                <HospitalSwitcher memberships={(user?.hospital_memberships || []).filter(
                  (membership) => membership.status === 'active',
                )} />
              ) : (
                <span className="hospital-admin-topbar__hospital">{hospitalName}</span>
              )}
            </div>
          </div>

          <div className="admin-topbar__user">
            <div className="hospital-admin-notifications">
              <button
                type="button"
                className="hospital-admin-notifications__button"
                aria-label={`Notifications, ${pendingRequestCount ?? 'unknown'} pending doctor requests`}
                aria-expanded={notificationsOpen}
                onClick={() => setNotificationsOpen((open) => !open)}
              >
                <Bell size={19} aria-hidden="true" />
                <span>{pendingRequestCount ?? '!'}</span>
              </button>
              {notificationsOpen && (
                <div className="hospital-admin-notifications__panel" role="status">
                  <strong>Notifications</strong>
                  {requestCountError
                    ? <p>{requestCountError}</p>
                    : <p>{pendingRequestCount} doctor registration {pendingRequestCount === 1 ? 'request is' : 'requests are'} waiting for review.</p>}
                  <Link to="/hospital/doctor-requests" onClick={() => setNotificationsOpen(false)}>
                    Review requests
                  </Link>
                </div>
              )}
            </div>
            <div className="hospital-admin-profile">
              <span className="admin-topbar__avatar" aria-hidden="true">HA</span>
              <span className="hospital-admin-profile__name">{administratorName}</span>
            </div>
          </div>
        </header>

        <main className="admin-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
