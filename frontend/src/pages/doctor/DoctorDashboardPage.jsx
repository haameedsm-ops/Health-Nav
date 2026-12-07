import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Building2, Clock3, ShieldCheck, X } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import { ManagementNotice, ManagementStat } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import {
  getMyDoctorProfile,
  getMyDoctorStatus,
  listAllMyAffiliations,
} from '../../services/doctorPortalService';
import './doctor-portal-pages.css';

const verificationLabels = {
  not_submitted: 'Not submitted',
  pending: 'Pending verification',
  needs_information: 'Information requested',
  resubmitted: 'Resubmitted for review',
  approved: 'Verified',
  rejected: 'Verification rejected',
};

const verificationVariants = {
  not_submitted: 'neutral',
  pending: 'warning',
  needs_information: 'warning',
  resubmitted: 'info',
  approved: 'success',
  rejected: 'error',
};

function countStatus(affiliations, status) {
  return affiliations.filter((item) => item.status === status).length;
}

export default function DoctorDashboardPage() {
  const [data, setData] = useState({ loading: true, error: '', profile: null, status: null, affiliations: [] });
  const [retry, setRetry] = useState(0);

  const load = useCallback(async (signal) => {
    setData((current) => ({ ...current, loading: true, error: '' }));
    try {
      const [profile, status, affiliationResponse] = await Promise.all([
        getMyDoctorProfile({ signal }),
        getMyDoctorStatus({ signal }),
        listAllMyAffiliations({ signal }),
      ]);
      if (!signal.aborted) {
        setData({ loading: false, error: '', profile, status, affiliations: affiliationResponse.results });
      }
    } catch (error) {
      if (!signal.aborted) {
        setData((current) => ({
          ...current,
          loading: false,
          error: getApiErrorMessage(error, 'Unable to load your doctor dashboard.'),
        }));
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  const verifiedAffiliations = data.affiliations.filter((item) => item.status === 'approved' && item.is_active);
  const verificationStatus = data.status?.verification_status;
  const stats = [
    { label: 'Verification', value: verificationStatus ? (verificationLabels[verificationStatus] || verificationStatus) : '—', icon: ShieldCheck, tone: verificationStatus === 'approved' ? 'green' : 'amber' },
    { label: 'Hospital affiliations', value: data.loading ? '—' : data.affiliations.length, icon: Building2, tone: 'teal' },
    { label: 'Active affiliations', value: data.loading ? '—' : verifiedAffiliations.length, icon: Activity, tone: 'green' },
    { label: 'Pending requests', value: data.loading ? '—' : countStatus(data.affiliations, 'pending'), icon: Clock3, tone: 'amber' },
    { label: 'Rejected requests', value: data.loading ? '—' : countStatus(data.affiliations, 'rejected'), icon: X, tone: 'blue' },
  ];

  return (
    <div className="doctor-portal-page">
      <PageHeader title="Doctor Dashboard" description="Review your professional profile, verification, and hospital affiliations." />
      {data.error && (
        <div className="doctor-portal-page__error">
          <ManagementNotice variant="error">{data.error}</ManagementNotice>
          <Button variant="secondary" onClick={() => setRetry((value) => value + 1)}>Try again</Button>
        </div>
      )}
      <section className="doctor-portal-page__stats" aria-label="Doctor account overview">
        {stats.map((item) => <ManagementStat key={item.label} {...item} />)}
      </section>
      {data.loading ? <HealthNavPageLoader label="Loading your doctor information" rows={3} /> : !data.error && (
        <>
          {verificationStatus && (
            <ManagementNotice variant={verificationStatus === 'approved' ? 'success' : verificationStatus === 'rejected' ? 'error' : 'info'}>
              <span className="doctor-portal-page__status-line">
                <Badge variant={verificationVariants[verificationStatus] || 'neutral'}>
                  {verificationLabels[verificationStatus] || verificationStatus}
                </Badge>
            {verificationStatus === 'not_submitted' && 'Submit professional details for review before HealthNav can mark your credentials verified.'}
            {verificationStatus === 'pending' && 'Your professional profile is waiting for Platform Admin review.'}
            {verificationStatus === 'needs_information' && (data.status.requested_information || 'Additional information is needed before review can continue.')}
            {verificationStatus === 'resubmitted' && 'Your updated professional information is waiting for Platform Admin review.'}
            {verificationStatus === 'rejected' && (data.status.rejection_reason || 'Review your profile and contact support if you need help.')}
            {verificationStatus === 'approved' && 'Your profile has been approved by the HealthNav Platform Admin.'}
            <Link to="/doctor/verification">Open verification</Link>
          </span>
            </ManagementNotice>
          )}
          <div className="doctor-portal-page__grid">
            <Card>
              <div className="doctor-portal-page__card-heading">
                <div><h2>Professional profile</h2><p>{data.profile.display_name}</p></div>
                <Link to="/doctor/profile">Manage profile</Link>
              </div>
              <dl className="doctor-portal-page__summary">
                <div><dt>Qualifications</dt><dd>{data.profile.qualifications || 'Not provided'}</dd></div>
                <div><dt>Specialization</dt><dd>{data.profile.specialization || 'Not provided'}</dd></div>
                <div><dt>Experience</dt><dd>{data.profile.experience_years} years</dd></div>
              </dl>
              {verificationStatus === 'approved' && verifiedAffiliations.length > 0 && (
                <Link className="doctor-portal-page__public-profile-link" to={`/doctors/${data.profile.id}`}>View public profile</Link>
              )}
            </Card>
            <Card>
              <div className="doctor-portal-page__card-heading">
                <div><h2>Hospital affiliations</h2><p>Requests are reviewed by each hospital’s administrator.</p></div>
                <Link to="/doctor/affiliations">Manage affiliations</Link>
              </div>
              {data.affiliations.length ? (
                <ul className="doctor-portal-page__affiliation-list">
                  {data.affiliations.slice(0, 4).map((affiliation) => (
                    <li key={affiliation.id}>
                      <div><strong>{affiliation.hospital_name}</strong><span>{affiliation.city || 'Location unavailable'}</span></div>
                      <Badge variant={affiliation.status === 'approved' ? 'success' : affiliation.status === 'pending' ? 'warning' : affiliation.status === 'rejected' ? 'error' : 'neutral'}>
                        {affiliation.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="doctor-portal-page__empty">No hospital affiliations yet. You can request affiliation with an approved hospital.</p>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
