const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(value) {
  return emailPattern.test(value.trim());
}

export function validateIndianPhone(value) {
  const digits = value.trim().replace(/[\s-]/g, '').replace(/^(?:\+91|0)/, '');
  return /^[6-9]\d{9}$/.test(digits);
}

export function validatePassword(value) {
  return value.length >= 8;
}

export function validateWebsite(value) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
