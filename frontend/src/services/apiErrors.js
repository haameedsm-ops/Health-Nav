function getErrorDetails(error) {
  const data = error?.response?.data;
  return data?.error?.details ?? data?.detail ?? data?.error ?? null;
}

function firstMessage(value) {
  if (Array.isArray(value)) return firstMessage(value[0]);
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object') {
    for (const nested of Object.values(value)) {
      const message = firstMessage(nested);
      if (message) return message;
    }
  }
  return '';
}

function unwrapErrorDetail(value) {
  if (typeof value !== 'string') return '';
  const match = value.match(/^\[?ErrorDetail\(string=['"](.*)['"], code=['"][^'"]+['"]\)\]?$/);
  if (match) return match[1];
  return value;
}

function normalizeResponseMessage(response) {
  if (!response) return '';
  if (typeof response === 'string') return unwrapErrorDetail(response);
  if (typeof response.detail === 'string') return unwrapErrorDetail(response.detail);
  if (typeof response.message === 'string') return unwrapErrorDetail(response.message);
  if (response.error) {
    if (typeof response.error === 'string') return unwrapErrorDetail(response.error);
    if (typeof response.error.message === 'string') return unwrapErrorDetail(response.error.message);
  }
  return unwrapErrorDetail(firstMessage(response.detail ?? response.error?.details ?? response));
}

export function getApiFieldErrors(error, fieldMap = {}) {
  const response = error?.response?.data;
  const details = getErrorDetails(error)
    || (response?.detail && typeof response.detail === 'object' ? response.detail : null)
    || (response && typeof response === 'object' && !Array.isArray(response) ? response : null);
  if (!details || typeof details !== 'object' || Array.isArray(details)) return {};

  return Object.fromEntries(
    Object.entries(details)
      .filter(([field]) => !['detail', 'error'].includes(field))
      .map(([field, value]) => [fieldMap[field] || field, firstMessage(value)])
      .filter(([, message]) => message),
  );
}

export function getApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.name === 'InvalidApiResponseError') {
    return error.message || 'HealthNav returned an unexpected response. Please try again later.';
  }
  const status = error?.response?.status;
  const data = error?.response?.data;
  const responseError = data?.error;
  const serverMessage = normalizeResponseMessage(data);

  if (!error?.response) {
    return 'Unable to reach HealthNav. Check your connection and try again.';
  }
  if (status === 400) {
    if (/invalid email or password/i.test(serverMessage)) {
      return 'Invalid email or password.';
    }
    const detailMessage = firstMessage(responseError?.details);
    if (detailMessage && !/review the submitted fields/i.test(detailMessage)) {
      return detailMessage;
    }
    return serverMessage || detailMessage || 'Please review the information you entered.';
  }
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return serverMessage || 'You do not have permission to complete this request.';
  if (status === 404) return 'The requested service or account was not found.';
  if (status === 409) return serverMessage || 'This information conflicts with an existing record.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status >= 500) return 'HealthNav is temporarily unavailable. Please try again later.';

  return serverMessage || fallback;
}
