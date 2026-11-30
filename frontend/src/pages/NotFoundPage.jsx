import { Link } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';
import EmptyState from '../components/ui/EmptyState';

export default function NotFoundPage() {
  return (
    <div style={{ paddingBlock: 'var(--space-12)' }}>
      <EmptyState
        icon={FileQuestion}
        title="Page not found"
        description="The page you are looking for does not exist or has been moved."
        action={
          <Link to="/" className="ui-btn ui-btn--primary ui-btn--md">
            Return Home
          </Link>
        }
      />
    </div>
  );
}
