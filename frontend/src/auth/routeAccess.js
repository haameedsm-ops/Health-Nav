export function getAuthenticatedLandingPath(user) {
  const roles = user?.roles || [];
  if (roles.includes('platform_admin')) return '/platform/dashboard';
  const membership = user?.hospital_memberships?.find((item) => item.status === 'active');
  if (membership) {
    return membership.hospital_status === 'approved'
      ? '/hospital/dashboard'
      : '/hospital/application';
  }
  if (roles.includes('doctor')) return '/doctor/dashboard';
  if (roles.includes('patient')) return '/';
  return '/';
}

export function hasHospitalMembership(user) {
  return Boolean(
    user?.hospital_memberships?.some(
      (membership) =>
        membership.status === 'active' && membership.hospital_status === 'approved',
    ),
  );
}
