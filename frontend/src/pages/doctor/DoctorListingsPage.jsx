import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Search, Stethoscope } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import { listHospitalDoctorListings } from '../../services/doctorService';
import {
  cancelDoctorListingClaim,
  disputeDoctorListingClaim,
  listAllDoctorListingClaims,
  resubmitDoctorListingClaim,
  submitDoctorListingClaim,
} from '../../services/doctorPortalService';
import './doctor-portal-pages.css';

const claimStatusVariant = {
  pending: 'warning',
  approved: 'success',
  rejected: 'error',
  disputed: 'info',
  cancelled: 'neutral',
};

function formatSchedule(schedule = []) {
  if (!schedule.length) return 'No schedule published';
  return schedule.map(({ day, start, end }) => (
    `${day[0].toUpperCase()}${day.slice(1)} ${start}–${end}`
  )).join(' · ');
}

export default function DoctorListingsPage() {
  const [listings, setListings] = useState([]);
  const [claims, setClaims] = useState([]);
  const [listingPagination, setListingPagination] = useState({ count: 0, next: null, previous: null });
  const [filters, setFilters] = useState({ name: '', specialization: '', city: '' });
  const [page, setPage] = useState(1);
  const [claimReasons, setClaimReasons] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);

  const load = useCallback(async (signal) => {
    try {
      const [listingResult, claimResult] = await Promise.all([
        listHospitalDoctorListings(
          {
            ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value.trim())),
            page,
            page_size: 20,
          },
          { signal },
        ),
        listAllDoctorListingClaims({ signal }),
      ]);
      if (!signal.aborted) {
        setListings(listingResult.results);
        setListingPagination({
          count: listingResult.count,
          next: listingResult.next,
          previous: listingResult.previous,
        });
        setClaims(claimResult.results);
        setError('');
      }
    } catch (requestError) {
      if (!signal.aborted) setError(getApiErrorMessage(requestError, 'Hospital listings could not be loaded.'));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  const claimsByListing = useMemo(() => {
    const latestClaims = new Map();
    for (const claim of claims) {
      if (!latestClaims.has(claim.listing_id)) {
        latestClaims.set(claim.listing_id, claim);
      }
    }
    return latestClaims;
  }, [claims]);

  async function refreshAfter(action, successMessage) {
    setSavingId(action.id);
    setError('');
    setNotice('');
    try {
      await action.run();
      setNotice(successMessage);
      setRetry((current) => current + 1);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'The listing claim could not be updated.'));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="doctor-portal-page">
      <PageHeader
        title="Hospital Doctor Listings"
        description="Find hospital-managed listings and request to claim a listing that represents you. Hospital listing details remain managed by the hospital."
      />
      {notice && <ManagementNotice variant="success">{notice}</ManagementNotice>}
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}

      <Card>
        <div className="doctor-portal-page__card-heading">
          <div><h2>Find a hospital listing</h2><p>Listings are public and can exist before a doctor has a HealthNav account.</p></div>
        </div>
        <div className="doctor-portal-page__form">
          <Input
            label="Doctor name"
            icon={Search}
            value={filters.name}
            onChange={(event) => {
              setPage(1);
              setFilters((current) => ({ ...current, name: event.target.value }));
            }}
            placeholder="Search by name"
          />
          <Input
            label="Specialization"
            value={filters.specialization}
            onChange={(event) => {
              setPage(1);
              setFilters((current) => ({ ...current, specialization: event.target.value }));
            }}
            placeholder="For example, cardiology"
          />
          <Input
            label="City"
            value={filters.city}
            onChange={(event) => {
              setPage(1);
              setFilters((current) => ({ ...current, city: event.target.value }));
            }}
            placeholder="Search by city"
          />
        </div>
      </Card>

      <section className="doctor-portal-page__listings" aria-label="Hospital doctor listings">
        {loading ? <HealthNavPageLoader label="Loading hospital listings" rows={3} /> : listings.length ? listings.map((listing) => {
          const claim = claimsByListing.get(listing.id);
          return (
            <Card key={listing.id}>
              <article className="doctor-portal-page__listing">
                <div className="doctor-portal-page__card-heading">
                  <div>
                    <h2>{listing.display_name}</h2>
                    <p><Building2 size={15} aria-hidden="true" /> {listing.hospital_name} · {listing.city}</p>
                  </div>
                  {listing.credential_verified
                    ? <Badge variant="success">Professionally verified</Badge>
                    : <Badge variant="neutral">{listing.is_claimed ? 'Claimed, not verified' : 'Unclaimed listing'}</Badge>}
                </div>
                <p>{listing.specialization || 'Specialization not listed'} · {listing.qualifications || 'Qualifications not listed'}</p>
                {!!listing.languages?.length && <p>Languages: {listing.languages.join(', ')}</p>}
                {listing.department_name && <p>Department: {listing.department_name}</p>}
                {listing.designation && <p>Designation: {listing.designation}</p>}
                <p>{listing.experience_years} years of experience</p>
                {listing.consultation_fee != null && (
                  <p><strong>Hospital-specific fee:</strong> {listing.currency} {listing.consultation_fee}</p>
                )}
                <p className="doctor-portal-page__schedule">{formatSchedule(listing.schedule)}</p>
                {claim && (
                  <div className="doctor-portal-page__claim-status">
                    <Badge variant={claimStatusVariant[claim.status] || 'neutral'}>
                      Claim {claim.status}
                    </Badge>
                    {claim.hospital_decision_reason && <p>Hospital decision: {claim.hospital_decision_reason}</p>}
                    {claim.dispute_reason && <p>Dispute: {claim.dispute_reason}</p>}
                    {claim.resolution_reason && <p>Platform Admin resolution: {claim.resolution_reason}</p>}
                  </div>
                )}
                {!listing.is_claimed && (!claim || ['cancelled'].includes(claim.status)) && (
                  <div className="doctor-portal-page__claim-action">
                    <Input
                      label="Why are you claiming this listing? (optional)"
                      value={claimReasons[`listing-${listing.id}`] || ''}
                      onChange={(event) => setClaimReasons((current) => ({
                        ...current,
                        [`listing-${listing.id}`]: event.target.value,
                      }))}
                    />
                    <Button
                      disabled={savingId === listing.id}
                      isLoading={savingId === listing.id}
                      onClick={() => refreshAfter({
                        id: listing.id,
                        run: () => submitDoctorListingClaim({
                          listing: listing.id,
                          reason: claimReasons[`listing-${listing.id}`] || '',
                        }),
                      }, 'Your claim was sent to the hospital for review.')}
                    >
                      Claim listing
                    </Button>
                  </div>
                )}
                {claim?.status === 'pending' && (
                  <Button
                    variant="secondary"
                    disabled={savingId === claim.id}
                    isLoading={savingId === claim.id}
                    onClick={() => refreshAfter({
                      id: claim.id,
                      run: () => cancelDoctorListingClaim(claim.id),
                    }, 'Your pending claim was cancelled.')}
                  >
                    Cancel pending claim
                  </Button>
                )}
                {claim?.status === 'rejected' && (
                  <div className="doctor-portal-page__claim-action">
                    <Input
                      label="Correction or dispute reason"
                      value={claimReasons[`claim-${claim.id}`] || ''}
                      onChange={(event) => setClaimReasons((current) => ({
                        ...current,
                        [`claim-${claim.id}`]: event.target.value,
                      }))}
                    />
                    <Button
                      disabled={savingId === claim.id || !(claimReasons[`claim-${claim.id}`] || '').trim()}
                      isLoading={savingId === claim.id}
                      onClick={() => refreshAfter({
                        id: claim.id,
                        run: () => resubmitDoctorListingClaim(claim.id, claimReasons[`claim-${claim.id}`]),
                      }, 'Your corrected claim was resubmitted.')}
                    >
                      Resubmit claim
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={savingId === claim.id || !(claimReasons[`claim-${claim.id}`] || '').trim()}
                      onClick={() => refreshAfter({
                        id: claim.id,
                        run: () => disputeDoctorListingClaim(claim.id, claimReasons[`claim-${claim.id}`]),
                      }, 'Your dispute was sent to Platform Admin.')}
                    >
                      Dispute decision
                    </Button>
                  </div>
                )}
              </article>
            </Card>
          );
        }) : (
          <EmptyState
            icon={Stethoscope}
            title="No hospital listings found"
            description="Try a different search or check back later."
          />
        )}
      </section>

      {!loading && listingPagination.count > 0 && (
        <nav className="doctor-portal-page__pagination" aria-label="Hospital listing pages">
          <Button variant="secondary" disabled={!listingPagination.previous} onClick={() => setPage((current) => Math.max(1, current - 1))}>
            Previous
          </Button>
          <span>Page {page}</span>
          <Button variant="secondary" disabled={!listingPagination.next} onClick={() => setPage((current) => current + 1)}>
            Next
          </Button>
        </nav>
      )}

      <Card>
        <div className="doctor-portal-page__card-heading">
          <div><h2>Claim history</h2><p>Review prior hospital decisions and any Platform Admin dispute resolution.</p></div>
        </div>
        {claims.length ? (
          <ul className="doctor-portal-page__claim-history">
            {claims.map((claim) => (
              <li key={claim.id}>
                <div><strong>{claim.listing_name}</strong><span>{claim.hospital_name} · {claim.city}</span></div>
                <Badge variant={claimStatusVariant[claim.status] || 'neutral'}>{claim.status}</Badge>
                <span>{claim.events?.length || 0} history event{claim.events?.length === 1 ? '' : 's'}</span>
              </li>
            ))}
          </ul>
        ) : <p>No listing claims have been submitted.</p>}
      </Card>
    </div>
  );
}
