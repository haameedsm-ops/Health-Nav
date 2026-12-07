import { useEffect, useMemo, useState } from 'react';
import AuthContext from './authContext';
import api, {
  AUTH_LOGOUT_STORAGE_KEY,
  AUTH_STATE_CHANGED_EVENT,
  clearAccessToken,
  refreshAccessToken,
  setAccessToken,
} from '../services/api';
import { getApiErrorMessage } from '../services/apiErrors';
import {
  shouldAttemptSessionRestore,
  shouldShowSessionRestoreError,
} from './sessionRestore';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    let active = true;

    const clearSession = () => {
      clearAccessToken();
      setUser(null);
    };

    const handleStorage = (event) => {
      if (event.key === AUTH_LOGOUT_STORAGE_KEY && event.newValue === '1') {
        clearSession();
      }
    };

    window.addEventListener(AUTH_STATE_CHANGED_EVENT, clearSession);
    window.addEventListener('storage', handleStorage);

    const restoreSession = async () => {
      try {
        const loggedOut = window.localStorage.getItem(AUTH_LOGOUT_STORAGE_KEY) === '1';
        if (!shouldAttemptSessionRestore(document.cookie, loggedOut)) return;

        await refreshAccessToken();
        if (!active) return;
        const response = await api.get('/auth/me/');
        if (active) setUser(response.data);
      } catch (error) {
        clearSession();
        if (error.response?.status === 401) {
          window.localStorage.setItem(AUTH_LOGOUT_STORAGE_KEY, '1');
        }
        if (shouldShowSessionRestoreError(error)) {
          setSessionError(getApiErrorMessage(error, 'Your session could not be restored.'));
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    restoreSession();
    return () => {
      active = false;
      window.removeEventListener(AUTH_STATE_CHANGED_EVENT, clearSession);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/token/', { email, password });
    setAccessToken(data.access);
    window.localStorage.removeItem(AUTH_LOGOUT_STORAGE_KEY);
    setUser(data.user);
    setSessionError('');
    return data.user;
  };

  const registerPatient = async (details) => {
    const { data } = await api.post('/auth/register/patient/', details);
    setAccessToken(data.access);
    window.localStorage.removeItem(AUTH_LOGOUT_STORAGE_KEY);
    setUser(data.user);
    setSessionError('');
    return data;
  };

  const registerDoctor = async (details) => {
    const { data } = await api.post('/auth/register/doctor/', details, {
      headers: details instanceof FormData ? { 'Content-Type': 'multipart/form-data' } : undefined,
    });
    window.localStorage.setItem(AUTH_LOGOUT_STORAGE_KEY, '1');
    setSessionError('');
    return data;
  };

  const registerHospital = async (details) => {
    const { data } = await api.post('/hospitals/registration/', details, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    setUser((currentUser) => {
      if (!currentUser) return currentUser;
      const membership = {
        hospital_id: data.hospital_id,
        hospital_name: data.application.name,
        status: 'active',
        hospital_status: data.application.status,
      };
      return {
        ...currentUser,
        hospital_memberships: [
          ...(currentUser.hospital_memberships || []).filter(
            (item) => item.hospital_id !== membership.hospital_id,
          ),
          membership,
        ],
      };
    });
    return data;
  };

  const fetchCurrentUser = async () => {
    const { data } = await api.get('/auth/me/');
    setUser(data);
    return data;
  };

  const logout = async () => {
    let revoked = false;
    let requestError = null;
    const csrfCookie = document.cookie
      .split('; ')
      .find((item) => item.startsWith('healthnav_csrf='));
    const csrfToken = csrfCookie
      ? decodeURIComponent(csrfCookie.slice('healthnav_csrf='.length))
      : '';

    try {
      await api.post('/auth/logout/', {}, {
        headers: csrfToken ? { 'X-CSRFToken': csrfToken } : {},
      });
      revoked = true;
    } catch (error) {
      requestError = error;
    } finally {
      window.localStorage.setItem(AUTH_LOGOUT_STORAGE_KEY, '1');
      clearAccessToken();
      setUser(null);
      setSessionError('');
      window.dispatchEvent(new Event(AUTH_STATE_CHANGED_EVENT));
    }

    return { revoked, requestError };
  };

  const value = useMemo(() => ({
    user,
    isLoading,
    sessionError,
    isAuthenticated: Boolean(user),
    login,
    registerPatient,
    registerDoctor,
    registerHospital,
    fetchCurrentUser,
    logout,
  }), [user, isLoading, sessionError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
