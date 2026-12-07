import { useCallback, useEffect, useState } from 'react';
import { FileCheck2, RefreshCw, Send } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import { ManagementNotice } from '../../components/hospital-admin/ManagementPrimitives';
import { getApiErrorMessage } from '../../services/apiErrors';
import {
  listMyHospitalApplications,
  respondToHospitalApplication,
} from '../../services/hospitalService';
import './hospital-application-page.css';

const statusNames = {
  pending: 'Pending review',
  under_review: 'Under review',
  needs_information: 'Additional information requested',
  resubmitted: 'Response submitted',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};

const statusVariants = {
  pending: 'warning',
  under_review: 'info',
  needs_information: 'warning',
  resubmitted: 'info',
  approved: 'success',
  rejected: 'error',
  suspended: 'neutral',
};

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
}

export default function HospitalApplicationPage() {
  const [applications, setApplications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [responses, setResponses] = useState({});
  const [documents, setDocuments] = useState({});
  const [savingId, setSavingId] = useState(null);

  const loadApplications = useCallback(async (showLoading = false) => {
    if (showLoading) {
      setIsLoading(true);
      setError('');
    }
    try {
      setApplications(await listMyHospitalApplications());
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to load your hospital applications.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    listMyHospitalApplications()
      .then((result) => {
        if (active) setApplications(result);
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError, 'Unable to load your hospital applications.'));
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitResponse(event, application) {
    event.preventDefault();
    const response = responses[application.id]?.trim() || '';
    const registrationDocument = documents[application.id];
    if (!response && !registrationDocument) {
      setError('Add a response or upload a requested supporting document.');
      return;
    }

    const payload = new FormData();
    if (response) payload.append('response', response);
    if (registrationDocument) payload.append('registration_document', registrationDocument);
    setSavingId(application.id);
    setError('');
    setMessage('');
    try {
      await respondToHospitalApplication(application.id, payload);
      setResponses((current) => ({ ...current, [application.id]: '' }));
      setDocuments((current) => ({ ...current, [application.id]: null }));
      setMessage(`Your response for ${application.name} was submitted for review.`);
      await loadApplications();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Unable to submit your application response.'));
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="hospital-application-page">
      <PageHeader
        title="Hospital application status"
        description="Track review progress and respond to any requests from the HealthNav Platform Admin."
        actions={<Button variant="secondary" onClick={() => loadApplications(true)} disabled={isLoading}><RefreshCw size={15} aria-hidden="true" />Refresh</Button>}
      />
      {message && <ManagementNotice variant="success">{message}</ManagementNotice>}
      {error && <ManagementNotice variant="error">{error}</ManagementNotice>}
      {isLoading ? (
        <HealthNavPageLoader label="Loading your hospital applications" rows={2} />
      ) : applications.length ? (
        applications.map((application) => (
          <Card className="hospital-application-card" key={application.id}>
            <header className="hospital-application-card__header">
              <div>
                <h2>{application.name}</h2>
                <p>Submitted {formatDate(application.created_at)}</p>
              </div>
              <Badge variant={statusVariants[application.status] || 'neutral'}>
                {statusNames[application.status] || application.status}
              </Badge>
            </header>
            {application.status === 'needs_information' && (
              <form className="hospital-application-response" onSubmit={(event) => submitResponse(event, application)}>
                <label htmlFor={`application-response-${application.id}`}>Your response</label>
                <textarea
                  id={`application-response-${application.id}`}
                  value={responses[application.id] || ''}
                  onChange={(event) => setResponses((current) => ({
                    ...current,
                    [application.id]: event.target.value,
                  }))}
                  rows={4}
                  maxLength={2000}
                  placeholder="Provide the information requested by the reviewer."
                />
                <label className="hospital-application-response__file" htmlFor={`application-document-${application.id}`}>
                  <FileCheck2 size={16} aria-hidden="true" />
                  <span>{documents[application.id]?.name || 'Attach a supporting PDF, PNG, or JPEG (optional)'}</span>
                  <input
                    id={`application-document-${application.id}`}
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                    onChange={(event) => setDocuments((current) => ({
                      ...current,
                      [application.id]: event.target.files?.[0] || null,
                    }))}
                  />
                </label>
                <Button type="submit" isLoading={savingId === application.id} disabled={savingId !== null}>
                  <Send size={15} aria-hidden="true" />Submit response
                </Button>
              </form>
            )}
            <ol className="hospital-application-history">
              {(application.status_events || []).map((item, index) => (
                <li key={`${item.created_at}-${item.new_status}-${index}`}>
                  <Badge variant={statusVariants[item.new_status] || 'neutral'}>
                    {statusNames[item.new_status] || item.new_status}
                  </Badge>
                  <div>
                    <p>{item.reason || 'Application status updated.'}</p>
                    <time dateTime={item.created_at}>{formatDate(item.created_at)}</time>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        ))
      ) : (
        <Card><p>No hospital applications are associated with this account.</p></Card>
      )}
    </div>
  );
}
