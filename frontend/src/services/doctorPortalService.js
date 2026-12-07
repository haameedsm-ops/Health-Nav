import api from './api';
import { fetchAllPages } from './paginatedResults';

function getResults(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
}

export async function getMyDoctorProfile(options = {}) {
  const { data } = await api.get('/doctors/me/', options);
  return data;
}

export async function updateMyDoctorProfile(profile, options = {}) {
  const { data } = await api.patch('/doctors/me/', profile, options);
  return data;
}

export async function getMyDoctorStatus(options = {}) {
  const { data } = await api.get('/doctors/me/status/', options);
  return data;
}

export async function submitProfessionalVerification(payload, options = {}) {
  const { data } = await api.post('/doctors/me/verification/', payload, options);
  return data;
}

export async function uploadProfessionalVerificationDocument(payload, options = {}) {
  const { data } = await api.post('/doctors/me/verification/documents/', payload, {
    ...options,
    headers: { 'Content-Type': 'multipart/form-data', ...options.headers },
  });
  return data;
}

export async function listMyAffiliations(params = {}, options = {}) {
  const { data } = await api.get('/doctors/affiliations/', { params, ...options });
  const results = getResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}

export async function listAllMyAffiliations(options = {}) {
  const results = [];
  let page = 1;
  let count = 0;
  let hasNext = true;
  while (hasNext) {
    const response = await listMyAffiliations(
      { page, page_size: 100 },
      options,
    );
    results.push(...response.results);
    count = response.count;
    hasNext = Boolean(response.next);
    page += 1;
  }
  return { count, results };
}

export async function listMyDoctorInvitations(params = {}, options = {}) {
  const { data } = await api.get('/doctors/invitations/', { params, ...options });
  return {
    count: data?.count ?? getResults(data).length,
    results: getResults(data),
  };
}

export async function respondToDoctorInvitation(invitationId, action, reason = '', options = {}) {
  const { data } = await api.post(
    `/doctors/invitations/${invitationId}/respond/`,
    { action, reason },
    options,
  );
  return data;
}

export async function requestHospitalAffiliation(payload, options = {}) {
  const { data } = await api.post('/doctors/affiliations/', payload, options);
  return data;
}

export async function cancelHospitalAffiliation(id, options = {}) {
  const { data } = await api.post(`/doctors/affiliations/${id}/cancel/`, {}, options);
  return data;
}

export async function requestHospitalAffiliationEnd(id, reason, options = {}) {
  const { data } = await api.post(`/doctors/affiliations/${id}/end/`, { reason }, options);
  return data;
}

export async function respondToHospitalAffiliationEnd(id, action, reason = '', options = {}) {
  const { data } = await api.post(
    `/doctors/affiliations/${id}/respond-ending/`,
    { action, reason },
    options,
  );
  return data;
}

export async function listDoctorListingClaims(params = {}, options = {}) {
  const { data } = await api.get('/doctors/listing-claims/', { params, ...options });
  const results = getResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}

export async function listAllDoctorListingClaims(options = {}) {
  return fetchAllPages(
    (page, pageSize) => listDoctorListingClaims({ page, page_size: pageSize }, options),
  );
}

export async function submitDoctorListingClaim(payload, options = {}) {
  const { data } = await api.post('/doctors/listing-claims/', payload, options);
  return data;
}

export async function cancelDoctorListingClaim(id, options = {}) {
  const { data } = await api.post(`/doctors/listing-claims/${id}/cancel/`, {}, options);
  return data;
}

export async function resubmitDoctorListingClaim(id, reason, options = {}) {
  const { data } = await api.post(`/doctors/listing-claims/${id}/resubmit/`, { reason }, options);
  return data;
}

export async function disputeDoctorListingClaim(id, reason, options = {}) {
  const { data } = await api.post(`/doctors/listing-claims/${id}/dispute/`, { reason }, options);
  return data;
}
