import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { AuthProvider } from './auth/AuthProvider';
import useAuth from './auth/useAuth';
import HealthNavStartupScreen from './components/common/HealthNavStartupScreen';

function AppContent() {
  const { isLoading } = useAuth();

  return isLoading
    ? <HealthNavStartupScreen />
    : <RouterProvider router={router} />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
