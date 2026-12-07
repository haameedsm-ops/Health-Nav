import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HospitalDoctorRequestsPage from './HospitalDoctorRequestsPage';

const mocks = vi.hoisted(() => ({
  decideHospitalDoctorRequest: vi.fn(),
  listHospitalDoctorRequests: vi.fn(),
}));

vi.mock('../../auth/useAuth', () => ({
  default: () => ({
    user: {
      hospital_memberships: [{
        hospital_id: 3,
        hospital_name: 'QA Hospital',
        status: 'active',
        hospital_status: 'approved',
      }],
    },
  }),
}));

vi.mock('../../services/hospitalService', () => ({
  decideHospitalDoctorRequest: mocks.decideHospitalDoctorRequest,
  listHospitalDoctorRequests: mocks.listHospitalDoctorRequests,
  HOSPITAL_DOCTOR_REQUESTS_CHANGED_EVENT: 'healthnav:hospital-doctor-requests-changed',
}));

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listHospitalDoctorRequests.mockImplementation(async (_hospitalId, params = {}) => {
    const status = params.status || '';
    const result = status === '' || status === 'pending'
      ? [{
        id: 45,
        doctor_name: 'Dr Mira Example',
        doctor_email: 'mira@example.test',
        doctor_phone: '0000000000',
        specialization: 'Cardiology',
        department_name: 'Cardiology',
        qualifications: 'MBBS',
        status: 'pending',
        requested_at: '2026-12-01T10:00:00Z',
      }]
      : [];
    return {
      count: result.length,
      next: null,
      previous: null,
      results: params.page_size === 1 ? [] : result,
    };
  });
  mocks.decideHospitalDoctorRequest.mockResolvedValue({ id: 45, status: 'approved' });
});

describe('hospital affiliation request review', () => {
  it('shows API requests and refreshes the list after mocked approval', async () => {
    render(<MemoryRouter><HospitalDoctorRequestsPage /></MemoryRouter>);

    expect((await screen.findAllByText('mira@example.test')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'Approve Dr Mira Example' })[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm approval' }));

    expect(await screen.findByText(/affiliation request was approved/)).toBeTruthy();
    expect(mocks.decideHospitalDoctorRequest).toHaveBeenCalledWith('3', 45, 'approve', '');
    await waitFor(() => expect(mocks.listHospitalDoctorRequests.mock.calls.length).toBeGreaterThanOrEqual(10));
  });

  it('renders a clear empty state for an empty API response', async () => {
    mocks.listHospitalDoctorRequests.mockResolvedValue({
      count: 0, next: null, previous: null, results: [],
    });
    render(<MemoryRouter><HospitalDoctorRequestsPage /></MemoryRouter>);
    expect(await screen.findByText('No doctor affiliation requests')).toBeTruthy();
  });
});
