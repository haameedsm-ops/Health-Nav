import PlaceholderNotice from '../../components/common/PlaceholderNotice';

export default function PlatformDashboardPage() {
  return (
    <PlaceholderNotice
      title="Platform Admin Dashboard"
      description="Platform-wide summary of pending hospital verifications, registered hospitals, and user accounts."
      routePath="/admin/dashboard"
      portal="Platform Admin Portal"
    />
  );
}
