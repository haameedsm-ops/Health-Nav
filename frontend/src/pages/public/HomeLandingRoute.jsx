import MarketingLayout from '../../layouts/MarketingLayout';
import PublicLayout from '../../layouts/PublicLayout';
import useAuth from '../../auth/useAuth';
import { HealthNavPageLoader } from '../../components/common/HealthNavLoading';
import HomePage from './HomePage';
import MarketingHomePage from './MarketingHomePage';

export default function HomeLandingRoute() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <HealthNavPageLoader label="Restoring your HealthNav session" rows={2} />;
  }

  if (user?.roles?.includes('patient')) {
    return (
      <PublicLayout>
        <HomePage />
      </PublicLayout>
    );
  }

  return (
    <MarketingLayout>
      <MarketingHomePage />
    </MarketingLayout>
  );
}
