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
import useAuth from '../../auth/useAuth';
import useHospitalAdmin from '../../context/useHospitalAdmin';
import { getApiErrorMessage } from '../../services/apiErrors';
import {
  getHospitalProfile,
  listAllHospitalDoctors,
  listAllHospitalResources,
} from '../../services/hospitalAdminService';
import { listHospitalDoctorRequests } from '../../services/hospitalService';
import './dashboard.css';
import './hospital-management.css';

const statisticItems = [
  { key: 'departments', label: 'Departments', icon: Layers },
  { key: 'facilities', label: 'Facilities', icon: Building2 },
  { key: 'services', label: 'Active services', icon: Activity },
  { key: 'diagnostics', label: 'Diagnostic tests', icon: FlaskConical },
  { key: 'doctors', label: 'Approved affiliated doctors', icon: Stethoscope },
  { key: 'requests', label: 'Pending doctor requests', icon: UserPlus },
];

export default function HospitalDashboardPage() {
  const { user } = useAuth();
  const { hospitalId, hospital } = useHospitalAdmin();
  const [profile, setProfile] = useState(null);
  const [statistics, setStatistics] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    setProfile(null);
    setStatistics({});

    try {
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
      ]);
      if (signal?.aborted) return;

      const [departments, facilities, services, diagnostics, doctors, requests] = results;
      const nextStatistics = {};
      if (departments.status === 'fulfilled') {
        nextStatistics.departments = departments.value.results.length;
      }
      if (facilities.status === 'fulfilled') {
        nextStatistics.facilities = facilities.value.results.length;
      }
      if (services.status === 'fulfilled') {
        nextStatistics.services = services.value.results.filter((item) => item.is_active && item.is_available).length;
      }
      if (diagnostics.status === 'fulfilled') {
        nextStatistics.diagnostics = diagnostics.value.results.filter((item) => item.is_active).length;
      }
      if (doctors.status === 'fulfilled') nextStatistics.doctors = doctors.value.count;
      if (requests.status === 'fulfilled') nextStatistics.requests = requests.value.count;
      setStatistics(nextStatistics);

      const failed = results.filter((result) => result.status === 'rejected');
      if (failed.length) setError(getApiErrorMessage(failed[0].reason, 'Some dashboard statistics could not be loaded.'));
    } catch (requestError) {
      if (!signal?.aborted) setError(getApiErrorMessage(requestError, 'Hospital dashboard could not be loaded.'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [hospitalId]);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const status = profile?.status || hospital?.hospital_status;
  const administratorName = user?.full_name || user?.email || 'Hospital administrator';

  return (
    <div className="hospital-dashboard">
      <PageHeader
        title={`Welcome back, ${administratorName}`}
        description="Live overview of your hospital workspace."
        actions={status && <Badge variant={status === 'approved' ? 'success' : 'warning'}>Hospital {status}</Badge>}
        className="hospital-dashboard__page-header"
      />
      {error && <p className="management-notice management-notice--error" role="alert">{error}</p>}
      <section className="hospital-dashboard__hospital-banner" aria-label="Hospital overview">
        <div className="hospital-dashboard__hospital-icon"><Building2 size={24} aria-hidden="true" /></div>
        <div className="hospital-dashboard__hospital-copy">
          <p>Managing</p>
          <h2>{profile?.name || hospital?.hospital_name || 'Hospital'}</h2>
        </div>
        <div className="hospital-dashboard__completion">
          <span>Approval status</span>
          <strong>{status ? status[0].toUpperCase() + status.slice(1) : 'Unavailable'}</strong>
        </div>
      </section>

      {status === 'approved' ? (
        <section className="hospital-dashboard__stats" aria-label="Hospital statistics" aria-busy={loading}>
          {statisticItems.map(({ key, label, icon: Icon }) => (
            <Card className="hospital-stat-card" key={key}>
              <div className={`hospital-stat-card__icon hospital-stat-card__icon--${key}`}>
                <Icon size={20} aria-hidden="true" />
              </div>
              <div className="hospital-stat-card__value">
                {loading ? '…' : statistics[key] ?? '—'}
              </div>
              <h2>{label}</h2>
              <p>{statistics[key] === undefined && !loading ? 'Unavailable' : 'Current records'}</p>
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
          <Link className="hospital-dashboard__action" to="/hospital/profile"><span><Building2 size={19} aria-hidden="true" /></span><strong>Edit Hospital Profile</strong></Link>
          <Link className="hospital-dashboard__action" to="/hospital/doctors"><span><UsersRound size={19} aria-hidden="true" /></span><strong>View Affiliated Doctors</strong></Link>
          <Link className="hospital-dashboard__action" to="/hospital/departments"><span><Layers size={19} aria-hidden="true" /></span><strong>Manage Departments</strong></Link>
          <Link className="hospital-dashboard__action" to="/hospital/facilities"><span><Building2 size={19} aria-hidden="true" /></span><strong>Manage Facilities</strong></Link>
        </div>
      </section>

      <div className="hospital-dashboard__lower-grid">
        <Card className="hospital-dashboard__activity" title="Recent activity">
          <EmptyState
            icon={Activity}
            title="Activity unavailable"
            description="The backend does not currently expose a hospital activity feed."
          />
        </Card>
        <Card className="hospital-dashboard__checklist" title="Quick links">
          <ul className="hospital-dashboard__checklist-list">
            <li><Link to="/hospital/services">Manage services and pricing</Link></li>
            <li><Link to="/hospital/diagnostics">Manage diagnostics</Link></li>
            <li><Link to="/hospital/doctor-requests">Review doctor affiliation requests</Link></li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
