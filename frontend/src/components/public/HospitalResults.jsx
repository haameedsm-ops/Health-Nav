import { SearchX } from 'lucide-react';
import EmptyState from '../ui/EmptyState';
import { HealthNavPageLoader } from '../common/HealthNavLoading';
import HospitalCard from './HospitalCard';

function LoadingState() {
  return <HealthNavPageLoader label="Loading hospitals" variant="lines" rows={4} />;
}

export default function HospitalResults({
  hospitals,
  isLoading = false,
  emptyDescription = 'Try another hospital name or city, or clear filters to see more hospitals.',
}) {
  if (isLoading) return <LoadingState />;

  if (!hospitals.length) {
    return (
      <EmptyState
        icon={SearchX}
        title="No hospitals found"
        description={emptyDescription}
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
