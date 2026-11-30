import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  Clock3,
  MapPin,
  ShieldOff,
  Stethoscope,
  X,
} from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Card from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import { ManagementNotice, ManagementStat } from '../../components/hospital-admin/ManagementPrimitives';
import {
  platformHospitalsDemo,
  readPlatformHospitals,
  PLATFORM_HOSPITALS_STORAGE_KEY,
  PLATFORM_HOSPITALS_UPDATED_EVENT,
} from '../../data/platformHospitalsDemo';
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
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getActivity(hospitals) {
  return hospitals.flatMap((hospital) => hospital.statusHistory.map((entry) => ({
    ...entry,
    hospitalId: hospital.id,
    hospitalName: hospital.name,
    registrationId: hospital.registrationId,
  }))).sort((a, b) => new Date(b.date) - new Date(a.date));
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

export default function PlatformDashboardPage() {
  const initial = useMemo(() => readPlatformHospitals(), []);
  const [hospitals, setHospitals] = useState(initial.records);
  const [storageError, setStorageError] = useState(initial.error);

  useEffect(() => {
    const updateHospitals = (event) => {
      if (event.detail) {
        setHospitals(event.detail);
        setStorageError('');
        return;
      }
      const current = readPlatformHospitals();
      setHospitals(current.records);
      setStorageError(current.error);
    };
    const handleStorage = (event) => {
      if (!event.key || event.key === PLATFORM_HOSPITALS_STORAGE_KEY) updateHospitals();
    };
    window.addEventListener(PLATFORM_HOSPITALS_UPDATED_EVENT, updateHospitals);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(PLATFORM_HOSPITALS_UPDATED_EVENT, updateHospitals);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const counts = useMemo(() => ({
    total: hospitals.length,
    pending: hospitals.filter((hospital) => hospital.status === 'pending').length,
    approved: hospitals.filter((hospital) => hospital.status === 'approved').length,
    rejected: hospitals.filter((hospital) => hospital.status === 'rejected').length,
    suspended: hospitals.filter((hospital) => hospital.status === 'suspended').length,
    doctors: hospitals.reduce((total, hospital) => total + hospital.doctorCount, 0),
  }), [hospitals]);
  const activity = useMemo(() => getActivity(hospitals), [hospitals]);
  const pending = useMemo(() => hospitals.filter((hospital) => hospital.status === 'pending')
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)).slice(0, 4), [hospitals]);
  const recentlyRegistered = useMemo(() => [...hospitals]
    .sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt)).slice(0, 5), [hospitals]);

  const stats = [
    { label: 'Total hospitals', value: counts.total, icon: Building2, tone: 'teal' },
    { label: 'Approved hospitals', value: counts.approved, icon: Check, tone: 'green' },
    { label: 'Pending hospitals', value: counts.pending, icon: Clock3, tone: 'amber' },
    { label: 'Rejected hospitals', value: counts.rejected, icon: X, tone: 'blue' },
    { label: 'Suspended hospitals', value: counts.suspended, icon: ShieldOff, tone: 'amber' },
    { label: 'Doctors across hospitals', value: counts.doctors, icon: Stethoscope, tone: 'teal' },
  ];

  return (
    <div className="platform-dashboard">
      <PageHeader title="Platform Dashboard" description="A current overview of hospital registrations and platform activity." />
      <ManagementNotice>Platform data is fictional demo content and is stored in this browser only.</ManagementNotice>
      {storageError && <ManagementNotice variant="error">{storageError}</ManagementNotice>}

      <section className="platform-dashboard__stats" aria-label="Platform statistics">
        {stats.map((stat) => <ManagementStat key={stat.label} {...stat} />)}
      </section>

      <div className="platform-dashboard__main-grid">
        <Card className="platform-dashboard__panel">
          <div className="platform-dashboard__panel-header">
            <div><h2>Hospital activity</h2><p>Recent registrations and status changes</p></div>
            <Link to="/platform/hospitals" className="platform-dashboard__text-link">View hospitals <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          {activity.length ? <ol className="platform-dashboard__activity">
            {activity.slice(0, 6).map((event, index) => (
              <li key={`${event.hospitalId}-${event.status}-${event.date}-${index}`}>
                <span className={`platform-dashboard__activity-dot platform-dashboard__activity-dot--${event.status}`} aria-hidden="true" />
                <div><strong>{event.hospitalName}</strong><p>{event.detail}</p><time dateTime={event.date}>{formatDate(event.date)}</time></div>
                <Badge variant={statusVariants[event.status]}>{statusNames[event.status]}</Badge>
              </li>
            ))}
          </ol> : <p className="platform-dashboard__empty">No hospital activity is available yet.</p>}
        </Card>

        <Card className="platform-dashboard__panel">
          <div className="platform-dashboard__panel-header">
            <div><h2>Pending approvals</h2><p>{counts.pending} applications need review</p></div>
            <Badge variant={counts.pending ? 'warning' : 'success'}>{counts.pending} pending</Badge>
          </div>
          {pending.length ? <div className="platform-dashboard__hospital-list">
            {pending.map((hospital) => (
              <HospitalRow key={hospital.id} hospital={hospital} action={
                <Link className="platform-dashboard__review-link" to={`/platform/hospital-approvals?search=${encodeURIComponent(hospital.name)}&status=pending`}>Review</Link>
              } />
            ))}
          </div> : <p className="platform-dashboard__empty">There are no pending hospital applications.</p>}
          <Link className="platform-dashboard__panel-footer" to="/platform/hospital-approvals?status=pending">Open approval queue <ArrowRight size={15} aria-hidden="true" /></Link>
        </Card>

        <Card className="platform-dashboard__panel platform-dashboard__recent">
          <div className="platform-dashboard__panel-header">
            <div><h2>Recently registered hospitals</h2><p>Latest applications in the demo directory</p></div>
            <Link to="/platform/hospitals" className="platform-dashboard__text-link">View all <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          {recentlyRegistered.length ? <div className="platform-dashboard__hospital-list">
            {recentlyRegistered.map((hospital) => <HospitalRow key={hospital.id} hospital={hospital} />)}
          </div> : <p className="platform-dashboard__empty">No hospitals have registered yet.</p>}
        </Card>

        <Card className="platform-dashboard__panel platform-dashboard__quick-actions">
          <div className="platform-dashboard__panel-header"><div><h2>Quick actions</h2><p>Jump to a hospital status group</p></div></div>
          <div className="platform-dashboard__quick-links">
            <Link to="/platform/hospitals">View all hospitals <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link to="/platform/hospital-approvals?status=pending">Review pending approvals <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link to="/platform/hospitals?status=approved">View approved hospitals <ArrowRight size={15} aria-hidden="true" /></Link>
            <Link to="/platform/hospitals?status=rejected">View rejected hospitals <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
          <p className="platform-dashboard__demo-caption">Demo dataset initialized with {platformHospitalsDemo.length} fictional hospital records.</p>
        </Card>
      </div>
    </div>
  );
}
