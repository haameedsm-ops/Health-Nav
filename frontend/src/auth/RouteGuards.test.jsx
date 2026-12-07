import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthContext from './authContext';
import { GuestOnlyRoute, RequireAuthentication } from './RouteGuards';

afterEach(cleanup);

function renderProtected(path, role, auth) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path={path}
            element={(
              <RequireAuthentication role={role}>
                <h1>Protected {role} content</h1>
              </RequireAuthentication>
            )}
          />
          <Route path="/login" element={<h1>Login page</h1>} />
          <Route path="/hospital/application" element={<h1>Hospital application</h1>} />
          <Route path="/" element={<h1>Public home</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('role-protected routes', () => {
  it('redirects logged-out users to login', async () => {
    renderProtected('/patient/dashboard', 'patient', { user: null, isLoading: false });
    expect(await screen.findByRole('heading', { name: 'Login page' })).toBeTruthy();
  });

  it('allows a patient on patient routes and denies a patient on doctor routes', async () => {
    const patientAuth = { user: { roles: ['patient'] }, isLoading: false };
    const allowed = renderProtected('/patient/dashboard', 'patient', patientAuth);
    expect(await screen.findByRole('heading', { name: 'Protected patient content' })).toBeTruthy();
    allowed.unmount();

    renderProtected('/doctor/dashboard', 'doctor', patientAuth);
    expect(await screen.findByRole('heading', { name: 'Access restricted' })).toBeTruthy();
  });

  it('allows a doctor on doctor routes', async () => {
    renderProtected('/doctor/dashboard', 'doctor', {
      user: { roles: ['doctor'] },
      isLoading: false,
    });
    expect(await screen.findByRole('heading', { name: 'Protected doctor content' })).toBeTruthy();
  });

  it('requires an active approved hospital membership', async () => {
    const valid = renderProtected('/hospital/dashboard', 'hospital_admin', {
      user: {
        roles: ['hospital_admin'],
        hospital_memberships: [{ status: 'active', hospital_status: 'approved' }],
      },
      isLoading: false,
    });
    expect(await screen.findByRole('heading', { name: 'Protected hospital_admin content' })).toBeTruthy();
    valid.unmount();

    renderProtected('/hospital/dashboard', 'hospital_admin', {
      user: {
        roles: ['hospital_admin'],
        hospital_memberships: [{ status: 'revoked', hospital_status: 'approved' }],
      },
      isLoading: false,
    });
    expect(await screen.findByRole('heading', { name: 'Access restricted' })).toBeTruthy();
  });

  it('routes active membership at an unapproved hospital to its application', async () => {
    renderProtected('/hospital/dashboard', 'hospital_admin', {
      user: {
        roles: ['hospital_admin'],
        hospital_memberships: [{ status: 'active', hospital_status: 'pending' }],
      },
      isLoading: false,
    });
    expect(await screen.findByRole('heading', { name: 'Hospital application' })).toBeTruthy();
  });

  it('allows a platform admin and denies another role', async () => {
    const allowed = renderProtected('/platform/dashboard', 'platform_admin', {
      user: { roles: ['platform_admin'] },
      isLoading: false,
    });
    expect(await screen.findByRole('heading', { name: 'Protected platform_admin content' })).toBeTruthy();
    allowed.unmount();

    renderProtected('/platform/dashboard', 'platform_admin', {
      user: { roles: ['doctor'] },
      isLoading: false,
    });
    expect(await screen.findByRole('heading', { name: 'Access restricted' })).toBeTruthy();
  });

  it('waits for session restoration before deciding access', async () => {
    renderProtected('/patient/dashboard', 'patient', { user: null, isLoading: true });
    expect(await screen.findByText('Restoring your HealthNav session')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Login page' })).toBeNull();
  });

  it('returns an authenticated user from guest-only routes to a safe role landing', async () => {
    render(
      <AuthContext.Provider value={{ user: { roles: ['doctor'] }, isLoading: false }}>
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<GuestOnlyRoute><h1>Login page</h1></GuestOnlyRoute>} />
            <Route path="/doctor/dashboard" element={<h1>Doctor dashboard</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(await screen.findByRole('heading', { name: 'Doctor dashboard' })).toBeTruthy();
  });
});
