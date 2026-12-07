const CSRF_COOKIE_NAME = 'healthnav_csrf';

export function shouldAttemptSessionRestore(cookieString, loggedOut) {
  if (loggedOut) return false;

  return cookieString.split(';').some((cookie) => {
    const [name, ...valueParts] = cookie.trim().split('=');
    return name === CSRF_COOKIE_NAME && valueParts.join('=').trim().length > 0;
  });
}

export function shouldShowSessionRestoreError(error) {
  return !error?.response || error.response.status !== 401;
}
