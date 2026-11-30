import axios from 'axios';

export const AUTH_LOGOUT_STORAGE_KEY = 'healthnav_logged_out';
export const AUTH_STATE_CHANGED_EVENT = 'healthnav:auth-state-changed';

let accessToken = null;
let refreshRequest = null;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function setAccessToken(token) {
  accessToken = typeof token === 'string' && token.trim() ? token : null;
}

export function clearAccessToken() {
  accessToken = null;
}

function notifyAuthenticationChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_STATE_CHANGED_EVENT));
  }
}

function getCookie(name) {
  if (typeof document === 'undefined') return '';

  const cookie = document.cookie
    .split('; ')
    .find((item) => item.startsWith(`${name}=`));

  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : '';
}

export function refreshAccessToken() {
  if (!refreshRequest) {
    const csrfToken = getCookie('healthnav_csrf');
    refreshRequest = api
      .post('/auth/token/refresh/', {}, {
        headers: csrfToken ? { 'X-CSRFToken': csrfToken } : {},
      })
      .then(({ data }) => {
        if (!data.access) {
          throw new Error('The refresh response did not include an access token.');
        }
        setAccessToken(data.access);
        return data.access;
      })
      .catch((error) => {
        clearAccessToken();
        notifyAuthenticationChanged();
        throw error;
      })
      .finally(() => {
        refreshRequest = null;
      });
  }

  return refreshRequest;
}

api.interceptors.request.use(
  (config) => {
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const request = error.config;
    const isAuthEndpoint = /\/auth\/(?:token\/|register\/)/.test(request?.url || '');

    if (
      error.response?.status !== 401
      || !request
      || request._retry
      || isAuthEndpoint
      || !request.headers?.Authorization
    ) {
      return Promise.reject(error);
    }

    request._retry = true;
    try {
      const token = await refreshAccessToken();
      request.headers.Authorization = `Bearer ${token}`;
      return api(request);
    } catch (refreshError) {
      clearAccessToken();
      notifyAuthenticationChanged();
      return Promise.reject(refreshError);
    }
  },
);

export default api;
