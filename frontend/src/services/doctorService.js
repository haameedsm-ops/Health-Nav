import api from './api';

function getResults(data) {
  if (Array.isArray(data)) return data;
  return Array.isArray(data?.results) ? data.results : [];
}

function normalizeDoctor(doctor) {
  return {
    ...doctor,
    affiliations: Array.isArray(doctor?.affiliations) ? doctor.affiliations : [],
    languages: Array.isArray(doctor?.languages) ? doctor.languages : [],
  };
}

export async function listDoctors(params = {}, options = {}) {
  const { data } = await api.get('/public/doctors/', { params, ...options });
  const results = getResults(data);

  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results: results.map(normalizeDoctor),
  };
}

export async function getDoctor(id, options = {}) {
  const { data } = await api.get(`/public/doctors/${id}/`, options);
  return normalizeDoctor(data);
}
