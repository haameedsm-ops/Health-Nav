export function getAuthenticatedLandingPath(user) {
  const roles = user?.roles || [];
  if (roles.includes('platform_admin')) return '/admin/dashboard';
  if (user?.hospital_memberships?.some((membership) => membership.status === 'active')) {
    return '/hospital/dashboard';
  }
  if (roles.includes('doctor')) return '/doctor/dashboard';
  return '/';
}

export function hasHospitalMembership(user) {
  return Boolean(
    user?.hospital_memberships?.some((membership) => membership.status === 'active'),
  );
}
