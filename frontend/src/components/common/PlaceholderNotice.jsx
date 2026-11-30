import { Construction } from 'lucide-react';
import Badge from '../ui/Badge';
import Card from '../ui/Card';
import EmptyState from '../ui/EmptyState';
import PageHeader from '../ui/PageHeader';

export default function PlaceholderNotice({
  title,
  description,
  routePath,
  portal = 'Public Portal',
}) {
  return (
    <div>
      <PageHeader
        title={title}
        description={description}
        actions={<Badge variant="warning">Milestone 5.1 Placeholder</Badge>}
      />

      <Card>
        <EmptyState
          icon={Construction}
          title={`${title} — Under Development`}
          description={`This placeholder view for "${routePath}" (${portal}) confirms routing, layout shell, and design tokens are wired correctly.`}
        />
      </Card>
    </div>
  );
}
