import MarketingLayout from '../../layouts/MarketingLayout';
import PublicLayout from '../../layouts/PublicLayout';
import useAuth from '../../auth/useAuth';
import Spinner from '../../components/ui/Spinner';
import HomePage from './HomePage';
import MarketingHomePage from './MarketingHomePage';

export default function HomeLandingRoute() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <main className="auth-page" aria-live="polite">
        <Spinner label="Restoring your HealthNav session" />
      </main>
    );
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
