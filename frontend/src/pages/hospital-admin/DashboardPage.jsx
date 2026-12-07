import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  FlaskConical,
  Layers,
  Stethoscope,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavInlineLoader } from '../../components/common/HealthNavLoading';
import useAuth from '../../auth/useAuth';
import useHospitalAdmin from '../../context/useHospitalAdmin';
import { getApiErrorMessage } from '../../services/apiErrors';
import {
  getHospitalProfile,
  listHospitalActivity,
  listAllHospitalDoctors,
  listAllHospitalResources,
} from '../../services/hospitalAdminService';
import { listHospitalDoctorInvitations, listHospitalDoctorRequests } from '../../services/hospitalService';
import './dashboard.css';
import './hospital-management.css';

const statisticItems = [
  {
    key: 'doctors',
    label: 'Verified affiliated doctors',
    description: 'Active affiliations with verified doctors.',
    emptyMessage: 'No active, verified affiliated doctors yet.',
    actionLabel: 'Manage doctors',
    to: '/hospital/doctors',
    icon: Stethoscope,
  },
  {
    key: 'departments',
    label: 'Active departments',
    description: 'Departments currently active in your directory.',
    emptyMessage: 'No active departments yet.',
    actionLabel: 'Manage departments',
    to: '/hospital/departments',
    icon: Layers,
  },
  {
    key: 'facilities',
    label: 'Available facilities',
    description: 'Active facilities currently marked available.',
    emptyMessage: 'No available facilities yet.',
    actionLabel: 'Manage facilities',
    to: '/hospital/facilities',
    icon: Building2,
  },
  {
    key: 'services',
    label: 'Available services',
    description: 'Services that are active and available.',
    emptyMessage: 'No active, available services yet.',
    actionLabel: 'Manage services',
    to: '/hospital/services',
    icon: Activity,
  },
  {
    key: 'diagnostics',
    label: 'Available diagnostics',
    description: 'Diagnostic tests that are active and available.',
    emptyMessage: 'No active, available diagnostic tests yet.',
    actionLabel: 'Manage diagnostics',
    to: '/hospital/diagnostics',
    icon: FlaskConical,
  },
  {
    key: 'requests',
    label: 'Pending requests / invitations',
    description: 'Affiliation requests and invitations awaiting action.',
    emptyMessage: 'No pending affiliation requests or invitations.',
    actionLabel: 'Review requests',
    to: '/hospital/doctor-requests',
    icon: UserPlus,
  },
];

const quickActions = [
  { label: 'Edit Hospital Profile', to: '/hospital/profile', icon: Building2 },
  { label: 'View Affiliated Doctors', to: '/hospital/doctors', icon: UsersRound },
  { label: 'Manage Departments', to: '/hospital/departments', icon: Layers },
  { label: 'Manage Facilities', to: '/hospital/facilities', icon: Building2 },
];

const profileCompletionFields = [
  'name',
  'hospital_type',
  'contact_phone',
  'contact_email',
  'city',
  'state',
  'postal_code',
];

export default function HospitalDashboardPage() {
  const { user } = useAuth();
  const { hospitalId, hospital } = useHospitalAdmin();
  const [profile, setProfile] = useState(null);
  const [statistics, setStatistics] = useState({});
  const [activity, setActivity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryVersion, setRetryVersion] = useState(0);
  const membershipStatus = hospital?.hospital_status;

  const loadDashboard = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    setProfile(null);
    setStatistics({});
    setActivity(null);

    try {
      if (membershipStatus && membershipStatus !== 'approved') return;

      const hospitalProfile = await getHospitalProfile(hospitalId, { signal });
      if (signal?.aborted) return;
      setProfile(hospitalProfile);

      if (hospitalProfile.status !== 'approved') {
        setLoading(false);
        return;
      }

      const results = await Promise.allSettled([
        listAllHospitalResources(hospitalId, 'departments', { signal }),
        listAllHospitalResources(hospitalId, 'facilities', { signal }),
        listAllHospitalResources(hospitalId, 'services', { signal }),
        listAllHospitalResources(hospitalId, 'diagnostics', { signal }),
        listAllHospitalDoctors(hospitalId, { signal }),
        listHospitalDoctorRequests(hospitalId, { status: 'pending', page_size: 1 }, { signal }),
        listHospitalDoctorInvitations(hospitalId, { status: 'pending', page_size: 1 }, { signal }),
        listHospitalActivity(hospitalId, { signal }),
      ]);
      if (signal?.aborted) return;

      const [departments, facilities, services, diagnostics, doctors, requests, invitations, recentActivity] = results;
      const nextStatistics = {};
      if (departments.status === 'fulfilled') {
        nextStatistics.departments = departments.value.results.filter((item) => item.is_active).length;
      }
      if (facilities.status === 'fulfilled') {
        nextStatistics.facilities = facilities.value.results.filter(
          (item) => item.is_active && item.availability === 'available',
        ).length;
      }
      if (services.status === 'fulfilled') {
        nextStatistics.services = services.value.results.filter((item) => item.is_active && item.is_available).length;
      }
      if (diagnostics.status === 'fulfilled') {
        nextStatistics.diagnostics = diagnostics.value.results.filter(
          (item) => item.is_active && item.is_available,
        ).length;
      }
      if (doctors.status === 'fulfilled') nextStatistics.doctors = doctors.value.count;
      if (requests.status === 'fulfilled') nextStatistics.requests = requests.value.count;
      if (invitations.status === 'fulfilled') nextStatistics.invitations = invitations.value.count;
      if (recentActivity.status === 'fulfilled') setActivity(recentActivity.value);
      setStatistics(nextStatistics);

      const failed = results.filter((result) => result.status === 'rejected');
      if (failed.length) setError(getApiErrorMessage(failed[0].reason, 'Some dashboard statistics could not be loaded.'));
    } catch (requestError) {
      if (!signal?.aborted) setError(getApiErrorMessage(requestError, 'Hospital dashboard could not be loaded.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [hospitalId, membershipStatus]);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard, retryVersion]);

  const status = profile?.status || hospital?.hospital_status;
  const administratorName = user?.full_name || user?.email || 'Hospital administrator';
  const statusLabel = status
    ? status.split('_').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
    : 'Unavailable';
  const location = [
    profile?.address,
    [profile?.city, profile?.state].filter(Boolean).join(', '),
    profile?.postal_code,
  ].filter(Boolean).join(' · ');
  const hospitalDetails = [profile?.hospital_type, location].filter(Boolean).join(' · ');
  const completedProfileFields = profile
    ? profileCompletionFields.filter((field) => String(profile[field] ?? '').trim()).length
    : null;
  const profileCompletion = completedProfileFields === null
    ? null
    : Math.round((completedProfileFields / profileCompletionFields.length) * 100);

  return (
    <div className="hospital-dashboard">
      <PageHeader
        title={`Welcome back, ${administratorName}`}
        description="Live overview of your hospital workspace."
        className="hospital-dashboard__page-header"
      />
      {error && (
        <div className="management-notice management-notice--error hospital-dashboard__error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setRetryVersion((version) => version + 1)}>Retry</button>
        </div>
      )}
      <section className="hospital-dashboard__hospital-banner" aria-label="Hospital overview">
        <div className="hospital-dashboard__hospital-icon"><Building2 size={24} aria-hidden="true" /></div>
        <div className="hospital-dashboard__hospital-copy">
          <p>Hospital overview</p>
          <h2>{profile?.name || hospital?.hospital_name || 'Hospital'}</h2>
          <p className="hospital-dashboard__hospital-details">
            {hospitalDetails || 'Hospital type and location are not listed.'}
          </p>
          {profileCompletion !== null && (
            <div className="hospital-dashboard__profile-completion">
              <div className="hospital-dashboard__completion-copy">
                <span>Profile completion</span>
                <strong>{profileCompletion}% · {completedProfileFields}/{profileCompletionFields.length} required fields</strong>
              </div>
              <div
                className="hospital-dashboard__progress"
                role="progressbar"
                aria-label="Hospital profile completion"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={profileCompletion}
              >
                <span style={{ width: `${profileCompletion}%` }} />
              </div>
            </div>
          )}
        </div>
        <div className="hospital-dashboard__approval">
          <span>Approval status</span>
          <Badge variant={status === 'approved' ? 'success' : 'warning'}>{statusLabel}</Badge>
          {status === 'approved' && hospitalId && (
            <Link className="hospital-dashboard__public-link" to={`/hospitals/${hospitalId}`}>
              View Public Portal
            </Link>
          )}
        </div>
      </section>

      {status === 'approved' ? (
        <section className="hospital-dashboard__stats" aria-label="Hospital statistics" aria-busy={loading}>
          {statisticItems.map(({ key, label, icon: Icon, description, emptyMessage, actionLabel, to }) => (
            <Card
              className={`hospital-stat-card${key === 'requests' ? ' hospital-stat-card--requests' : ''}`}
              key={key}
            >
              <div className="hospital-stat-card__topline">
                <div className={`hospital-stat-card__icon hospital-stat-card__icon--${key}`}>
                  <Icon size={20} aria-hidden="true" />
                </div>
                <div className="hospital-stat-card__value">
                  {loading
                    ? <HealthNavInlineLoader label={`Loading ${label.toLowerCase()}`} />
                    : key === 'requests'
                      ? `${statistics.requests ?? '—'} / ${statistics.invitations ?? '—'}`
                      : statistics[key] ?? '—'}
                </div>
              </div>
              <h2>{label}</h2>
              <p>
                  {key === 'requests' && (statistics.requests === undefined || statistics.invitations === undefined) && !loading
                  ? 'Could not load all pending actions.'
                  : statistics[key] === undefined && !loading
                      ? 'Could not load this statistic.'
                      : key === 'requests' && statistics.requests === 0 && statistics.invitations === 0
                        ? emptyMessage
                        : key !== 'requests' && statistics[key] === 0
                          ? emptyMessage
                          : description}
              </p>
              {!loading && key !== 'requests' && statistics[key] === 0 && (
                <Link className="hospital-stat-card__action" to={to}>
                  {actionLabel}
                </Link>
              )}
              {!loading && key === 'requests' && statistics.requests > 0 && (
                <Link className="hospital-stat-card__action" to="/hospital/doctor-requests">Review requests</Link>
              )}
              {!loading && key === 'requests' && statistics.invitations > 0 && (
                <Link className="hospital-stat-card__action" to="/hospital/doctors">Manage invitations</Link>
              )}
            </Card>
          ))}
        </section>
      ) : (
        <Card title="Hospital approval">
          <p>
            {status
              ? `Your hospital is ${status}. Management statistics will be available after approval.`
              : 'Hospital approval status is currently unavailable.'}
          </p>
        </Card>
      )}

      <section className="hospital-dashboard__quick-actions" aria-labelledby="hospital-quick-actions-title">
        <div className="hospital-dashboard__section-heading">
          <div><p>Hospital workspace</p><h2 id="hospital-quick-actions-title">Manage your hospital</h2></div>
        </div>
        <div className="hospital-dashboard__action-grid">
          {quickActions.map(({ label, to, icon: Icon }) => (
            <Link className="hospital-dashboard__action" key={label} to={to}>
              <span><Icon size={19} aria-hidden="true" /></span>
              <strong>{label}</strong>
            </Link>
          ))}
        </div>
      </section>

      <div className="hospital-dashboard__lower-grid">
        <Card className="hospital-dashboard__activity" title="Recent approval activity">
          {loading ? (
            <HealthNavInlineLoader label="Loading recent approval activity" />
          ) : activity === null ? (
            <EmptyState
              icon={Activity}
              title="Activity unavailable"
              description="Recent approval activity could not be loaded."
            />
          ) : activity.length ? (
            <ul className="hospital-dashboard__activity-list">
              {activity.map((event, index) => (
                <li key={`${event.created_at}-${index}`}>
                  <div>
                    <strong>
                      {event.previous_status
                        ? `${event.previous_status.replace(/_/g, ' ')} → ${event.new_status.replace(/_/g, ' ')}`
                        : event.new_status.replace(/_/g, ' ')}
                    </strong>
                    {event.reason && <p>{event.reason}</p>}
                    <time dateTime={event.created_at}>{new Date(event.created_at).toLocaleString()}</time>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Activity}
              title="No approval activity yet"
              description="Hospital status and approval changes will appear here."
            />
          )}
        </Card>
        <Card className="hospital-dashboard__checklist" title="Quick links">
          <ul className="hospital-dashboard__checklist-list">
            <li><Link to="/hospital/fees">Manage consultation fees</Link></li>
            <li><Link to="/hospital/services">Manage services</Link></li>
            <li><Link to="/hospital/diagnostics">Manage diagnostics</Link></li>
            <li><Link to="/hospital/doctor-requests">Review doctor affiliation requests</Link></li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
