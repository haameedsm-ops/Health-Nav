import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  Clock3,
  MapPin,
  ShieldOff,
  X,
} from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import { ManagementNotice, ManagementStat } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listPlatformHospitals } from '../../services/platformHospitalService';
import './platform-hospitals.css';

const statusNames = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};
const statusVariants = {
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
  suspended: 'neutral',
};

function formatDate(value) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function HospitalRow({ hospital, action }) {
  return (
    <div className="platform-dashboard__hospital-row">
      <span className="platform-dashboard__hospital-icon"><Building2 size={17} aria-hidden="true" /></span>
      <div className="platform-dashboard__hospital-copy">
        <strong>{hospital.name}</strong>
        <span><MapPin size={13} aria-hidden="true" />{hospital.city}, {hospital.state}</span>
      </div>
      {action || <Badge variant={statusVariants[hospital.status]}>{statusNames[hospital.status]}</Badge>}
    </div>
  );
}

export default function PlatformDashboardLivePage() {
  const [dashboard, setDashboard] = useState({
    loading: true,
    error: '',
    counts: { total: 0, pending: 0, approved: 0, rejected: 0, suspended: 0 },
    hospitals: [],
    pending: [],
  });
  const [retryCount, setRetryCount] = useState(0);

  const loadDashboard = useCallback(async (signal) => {
    setDashboard((current) => ({ ...current, loading: true, error: '' }));
    try {
      const [all, pendingResponse, ...statusResponses] = await Promise.all([
        listPlatformHospitals({ page_size: 100, ordering: '-created_at' }, { signal }),
        listPlatformHospitals({ status: 'pending', page_size: 4, ordering: '-created_at' }, { signal }),
        ...['pending', 'approved', 'rejected', 'suspended'].map((status) =>
          listPlatformHospitals({ status, page_size: 1 }, { signal })),
      ]);
      if (signal.aborted) return;
      const counts = {
        total: all.count,
        pending: statusResponses[0].count,
        approved: statusResponses[1].count,
        rejected: statusResponses[2].count,
        suspended: statusResponses[3].count,
      };
      setDashboard({ loading: false, error: '', counts, hospitals: all.results, pending: pendingResponse.results });
    } catch (error) {
      if (signal.aborted) return;
      setDashboard((current) => ({
        ...current,
        loading: false,
        error: getApiErrorMessage(error, 'Unable to load platform hospital data.'),
      }));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard, retryCount]);

  useEffect(() => {
    const update = () => setRetryCount((current) => current + 1);
    window.addEventListener('healthnav:platform-hospitals-changed', update);
    return () => window.removeEventListener('healthnav:platform-hospitals-changed', update);
  }, []);

  const activity = dashboard.hospitals.flatMap((hospital) => (
    (hospital.status_events || []).map((event) => ({
      ...event,
      hospital_id: hospital.id,
      hospital_name: hospital.name,
    }))
  )).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 6);
  const pending = dashboard.pending;
  const recent = [...dashboard.hospitals]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 5);

  const stats = [
    { label: 'Total hospitals', value: dashboard.counts.total, icon: Building2, tone: 'teal' },
    { label: 'Approved hospitals', value: dashboard.counts.approved, icon: Check, tone: 'green' },
    { label: 'Pending hospitals', value: dashboard.counts.pending, icon: Clock3, tone: 'amber' },
    { label: 'Rejected hospitals', value: dashboard.counts.rejected, icon: X, tone: 'blue' },
    { label: 'Suspended hospitals', value: dashboard.counts.suspended, icon: ShieldOff, tone: 'amber' },
  ];

  return (
    <div className="platform-dashboard">
      <PageHeader title="Platform Dashboard" description="A current overview of hospital registrations and platform activity." />
      {dashboard.error && (
        <div className="platform-dashboard__load-error">
          <ManagementNotice variant="error">{dashboard.error}</ManagementNotice>
          <button className="ui-btn ui-btn--secondary ui-btn--md" type="button" onClick={() => setRetryCount((current) => current + 1)}>
            Try again
          </button>
        </div>
      )}
      <section className="platform-dashboard__stats" aria-label="Platform statistics">
        {stats.map((stat) => <ManagementStat key={stat.label} {...stat} />)}
      </section>
      {dashboard.loading ? (
        <HealthNavPageLoader label="Loading platform hospital data" rows={3} />
      ) : !dashboard.error && (
        <div className="platform-dashboard__main-grid">
          <Card className="platform-dashboard__panel">
            <div className="platform-dashboard__panel-header">
              <div><h2>Hospital activity</h2><p>Recent activity from the latest 100 registrations</p></div>
              <Link to="/platform/hospitals" className="platform-dashboard__text-link">View hospitals <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
            {activity.length ? (
              <ol className="platform-dashboard__activity">
                {activity.map((event, index) => (
                  <li key={`${event.hospital_id}-${event.created_at}-${index}`}>
                    <span className={`platform-dashboard__activity-dot platform-dashboard__activity-dot--${event.new_status}`} aria-hidden="true" />
                    <div>
                      <strong>{event.hospital_name}</strong>
                      <p>{event.reason || `Hospital status changed to ${statusNames[event.new_status] || event.new_status}.`}</p>
                      <time dateTime={event.created_at}>{formatDate(event.created_at)}</time>
                    </div>
                    <Badge variant={statusVariants[event.new_status]}>{statusNames[event.new_status] || event.new_status}</Badge>
                  </li>
                ))}
              </ol>
            ) : <p className="platform-dashboard__empty">No hospital activity is available yet.</p>}
          </Card>

          <Card className="platform-dashboard__panel">
            <div className="platform-dashboard__panel-header">
              <div><h2>Pending approvals</h2><p>{dashboard.counts.pending} applications need review</p></div>
              <Badge variant={dashboard.counts.pending ? 'warning' : 'success'}>{dashboard.counts.pending} pending</Badge>
            </div>
            {pending.length ? (
              <div className="platform-dashboard__hospital-list">
                {pending.map((hospital) => (
                  <HospitalRow
                    key={hospital.id}
                    hospital={hospital}
                    action={<Link className="platform-dashboard__review-link" to={`/platform/hospital-approvals?search=${encodeURIComponent(hospital.name)}&status=pending`}>Review</Link>}
                  />
                ))}
              </div>
            ) : <p className="platform-dashboard__empty">There are no pending hospital applications.</p>}
            <Link className="platform-dashboard__panel-footer" to="/platform/hospital-approvals?status=pending">Open approval queue <ArrowRight size={15} aria-hidden="true" /></Link>
          </Card>

          <Card className="platform-dashboard__panel platform-dashboard__recent">
            <div className="platform-dashboard__panel-header">
              <div><h2>Recently registered hospitals</h2><p>Latest registrations from the backend</p></div>
              <Link to="/platform/hospitals" className="platform-dashboard__text-link">View all <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
            {recent.length ? (
              <div className="platform-dashboard__hospital-list">
                {recent.map((hospital) => <HospitalRow key={hospital.id} hospital={hospital} />)}
              </div>
            ) : <p className="platform-dashboard__empty">No hospitals have registered yet.</p>}
          </Card>

          <Card className="platform-dashboard__panel platform-dashboard__quick-actions">
            <div className="platform-dashboard__panel-header"><div><h2>Quick actions</h2><p>Open a hospital status group</p></div></div>
            <div className="platform-dashboard__quick-links">
              <Link to="/platform/hospitals">View all hospitals <ArrowRight size={15} aria-hidden="true" /></Link>
              <Link to="/platform/hospital-approvals?status=pending">Review pending approvals <ArrowRight size={15} aria-hidden="true" /></Link>
              <Link to="/platform/hospitals?status=approved">View approved hospitals <ArrowRight size={15} aria-hidden="true" /></Link>
              <Link to="/platform/hospitals?status=rejected">View rejected hospitals <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
