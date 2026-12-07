import api from './api';
import { InvalidApiResponseError, readPaginatedResponse } from './apiResponse';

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
  const response = readPaginatedResponse(data, 'doctor list');
  if (response.results.some((doctor) => !Number.isInteger(doctor.id) || typeof doctor.display_name !== 'string')) {
    throw new InvalidApiResponseError('doctor list');
  }
  return { ...response, results: response.results.map(normalizeDoctor) };
}

export async function getDoctor(id, options = {}) {
  const { data } = await api.get(`/public/doctors/${id}/`, options);
  return normalizeDoctor(data);
}

export async function listHospitalDoctorListings(params = {}, options = {}) {
  const { data } = await api.get('/public/doctors/hospital-listings/', { params, ...options });
  const results = getResults(data);
  return {
    count: data?.count ?? results.length,
    next: data?.next || null,
    previous: data?.previous || null,
    results,
  };
}
