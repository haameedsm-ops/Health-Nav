import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, ShieldAlert } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import {
  listAllPlatformAffiliationEndingDisputes,
  listAllPlatformDoctorListingClaimDisputes,
  resolvePlatformAffiliationEndingDispute,
  resolvePlatformDoctorListingClaimDispute,
} from '../../services/platformDoctorService';
import './platform-doctor-directory-disputes.css';

export default function PlatformDoctorDirectoryDisputesPage() {
  const [claims, setClaims] = useState([]);
  const [affiliations, setAffiliations] = useState([]);
  const [reasons, setReasons] = useState({});
  const [savingKey, setSavingKey] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  const load = useCallback(async (signal) => {
    try {
      const [claimResult, affiliationResult] = await Promise.all([
        listAllPlatformDoctorListingClaimDisputes({ signal }),
        listAllPlatformAffiliationEndingDisputes({ signal }),
      ]);
      if (!signal.aborted) {
        setClaims(claimResult.results);
        setAffiliations(affiliationResult.results);
        setError('');
      }
    } catch (requestError) {
      if (!signal.aborted) setError(getApiErrorMessage(requestError, 'Dispute queues could not be loaded.'));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  async function resolveClaim(claim, decision) {
    setNotice('');
    setError('');
    const key = `claim-${claim.id}`;
    const reason = (reasons[key] || '').trim();
    if (!reason) {
      setError('Enter a reason before resolving a listing claim dispute.');
      return;
    }
    setSavingKey(key);
    try {
      await resolvePlatformDoctorListingClaimDispute(claim.id, decision, reason);
      setNotice(`Claim dispute ${decision}. The hospital's original decision remains in the claim history.`);
      setRetry((current) => current + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The listing claim dispute could not be resolved.'));
    } finally {
      setSavingKey('');
    }
  }

  async function resolveAffiliation(affiliation, action) {
    setNotice('');
    setError('');
    const key = `affiliation-${affiliation.id}`;
    const reason = (reasons[key] || '').trim();
    if (!reason) {
      setError('Enter a reason before resolving an affiliation dispute.');
      return;
    }
    setSavingKey(key);
    try {
      await resolvePlatformAffiliationEndingDispute(affiliation.id, action, reason);
      setNotice(action === 'end' ? 'The affiliation was ended.' : 'The approved affiliation was maintained.');
      setRetry((current) => current + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The affiliation dispute could not be resolved.'));
    } finally {
      setSavingKey('');
    }
  }

  return (
    <div className="platform-admin-page">
      <PageHeader
        title="Doctor Directory Disputes"
        description="Resolve hospital listing claim disputes and affiliation-ending disputes separately from professional credential verification."
      />
      {notice && <ManagementNotice variant="success">{notice}</ManagementNotice>}
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}

      <Card>
        <div className="platform-admin-page__section-heading">
          <div><h2>Hospital listing claim disputes</h2><p>Review the doctor's dispute and the hospital's original decision before resolving.</p></div>
          <Badge variant="warning">{claims.length} open</Badge>
        </div>
        {loading ? <HealthNavPageLoader label="Loading listing disputes" rows={2} /> : claims.length ? (
          <div className="platform-admin-page__review-list">
            {claims.map((claim) => (
              <article className="platform-admin-page__review-card" key={claim.id}>
                <div className="platform-admin-page__review-header">
                  <div><h3>{claim.doctor_name} · {claim.listing_name}</h3><p>{claim.hospital_name} · {claim.city}</p></div>
                  <Badge variant="info">Disputed</Badge>
                </div>
                <p><strong>Hospital decision:</strong> {claim.hospital_decision || 'Not recorded'}{claim.hospital_decision_reason ? ` — ${claim.hospital_decision_reason}` : ''}</p>
                <p><strong>Doctor's dispute:</strong> {claim.dispute_reason}</p>
                <p>{claim.specialization || 'Specialization not provided'} · {claim.qualifications || 'Qualifications not provided'}</p>
                {claim.credential_verified && <Badge variant="success">Professional credentials verified</Badge>}
                <Input
                  label="Resolution reason"
                  value={reasons[`claim-${claim.id}`] || ''}
                  onChange={(event) => setReasons((current) => ({ ...current, [`claim-${claim.id}`]: event.target.value }))}
                />
                <div className="platform-admin-page__review-actions">
                  <Button
                    disabled={savingKey === `claim-${claim.id}`}
                    isLoading={savingKey === `claim-${claim.id}`}
                    onClick={() => resolveClaim(claim, 'approved')}
                  >
                    <ClipboardCheck size={16} aria-hidden="true" /> Approve claim
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={savingKey === `claim-${claim.id}`}
                    onClick={() => resolveClaim(claim, 'rejected')}
                  >
                    Uphold rejection
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : <EmptyState icon={ClipboardCheck} title="No listing claim disputes" description="Disputed hospital decisions will appear here." />}
      </Card>

      <Card>
        <div className="platform-admin-page__section-heading">
          <div><h2>Affiliation ending disputes</h2><p>Decide whether a disputed approved affiliation should end or remain active.</p></div>
          <Badge variant="warning">{affiliations.length} open</Badge>
        </div>
        {loading ? <HealthNavPageLoader label="Loading affiliation disputes" rows={2} /> : affiliations.length ? (
          <div className="platform-admin-page__review-list">
            {affiliations.map((affiliation) => (
              <article className="platform-admin-page__review-card" key={affiliation.id}>
                <div className="platform-admin-page__review-header">
                  <div><h3>{affiliation.doctor_name} · {affiliation.hospital_name}</h3><p>{affiliation.department_name || 'No department assigned'}</p></div>
                  <Badge variant="warning">Ending disputed</Badge>
                </div>
                <p><strong>Ending request:</strong> {affiliation.ending_reason || 'No reason recorded.'}</p>
                <Input
                  label="Resolution reason"
                  value={reasons[`affiliation-${affiliation.id}`] || ''}
                  onChange={(event) => setReasons((current) => ({ ...current, [`affiliation-${affiliation.id}`]: event.target.value }))}
                />
                <div className="platform-admin-page__review-actions">
                  <Button
                    disabled={savingKey === `affiliation-${affiliation.id}`}
                    isLoading={savingKey === `affiliation-${affiliation.id}`}
                    onClick={() => resolveAffiliation(affiliation, 'end')}
                  >
                    End affiliation
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={savingKey === `affiliation-${affiliation.id}`}
                    onClick={() => resolveAffiliation(affiliation, 'maintain')}
                  >
                    Maintain affiliation
                  </Button>
                </div>
              </article>
            ))}
          </div>
        ) : <EmptyState icon={ShieldAlert} title="No affiliation disputes" description="Disputed affiliation endings will appear here." />}
      </Card>
    </div>
  );
}
