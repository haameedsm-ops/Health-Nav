import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useContext } from 'react';
import AuthContext from './authContext';
import { AuthProvider } from './AuthProvider';
import api, { clearAccessToken } from '../services/api';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
  AUTH_LOGOUT_STORAGE_KEY: 'healthnav_logged_out',
  AUTH_STATE_CHANGED_EVENT: 'healthnav:auth-state-changed',
  clearAccessToken: vi.fn(),
  refreshAccessToken: vi.fn(),
  setAccessToken: vi.fn(),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

function AuthState() {
  const { user, isLoading, logout } = useContext(AuthContext);
  return (
    <>
      <output>{isLoading ? 'loading' : user ? 'authenticated' : 'signed out'}</output>
      <button type="button" onClick={logout}>Sign out</button>
    </>
  );
}

describe('authentication session lifecycle', () => {
  it('clears local authentication state on logout even if server logout fails', async () => {
    api.post.mockRejectedValueOnce(new Error('network unavailable'));
    render(<AuthProvider><AuthState /></AuthProvider>);
    await screen.findByText('signed out');

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(localStorage.getItem('healthnav_logged_out')).toBe('1'));
    expect(clearAccessToken).toHaveBeenCalled();
    expect(api.post).toHaveBeenCalledWith('/auth/logout/', {}, { headers: {} });
    expect(screen.getByText('signed out')).toBeTruthy();
  });
});
