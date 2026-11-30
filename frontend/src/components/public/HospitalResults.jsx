import { SearchX } from 'lucide-react';
import EmptyState from '../ui/EmptyState';
import HospitalCard from './HospitalCard';

function LoadingState() {
  return (
    <div className="hospital-results__loading" role="status" aria-label="Loading hospitals">
      <span className="ui-spinner ui-spinner--md" aria-hidden="true" />
      <span>Loading hospitals…</span>
    </div>
  );
}

export default function HospitalResults({ hospitals, isLoading = false }) {
  if (isLoading) return <LoadingState />;

  if (!hospitals.length) {
    return (
      <EmptyState
        icon={SearchX}
        title="No hospitals found"
        description="Try another hospital name or city, or clear filters to see more hospitals."
      />
    );
  }

  return (
    <div className="hospital-results__list" aria-live="polite">
      {hospitals.map((hospital) => (
        <HospitalCard key={hospital.id} hospital={hospital} />
      ))}
    </div>
  );
}
