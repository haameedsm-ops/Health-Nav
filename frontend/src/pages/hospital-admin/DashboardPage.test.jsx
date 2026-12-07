import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HospitalDashboardPage from './DashboardPage';

const mocks = vi.hoisted(() => ({
  getHospitalProfile: vi.fn(),
  listHospitalActivity: vi.fn(),
  listAllHospitalDoctors: vi.fn(),
  listAllHospitalResources: vi.fn(),
  listHospitalDoctorInvitations: vi.fn(),
  listHospitalDoctorRequests: vi.fn(),
}));

vi.mock('../../auth/useAuth', () => ({
  default: () => ({ user: { full_name: 'Hospital Admin' } }),
}));

vi.mock('../../context/useHospitalAdmin', () => ({
  default: () => ({
    hospitalId: 3,
    hospital: { hospital_id: 3, hospital_name: 'QA Hospital', hospital_status: 'approved' },
  }),
}));

vi.mock('../../services/hospitalAdminService', () => ({
  getHospitalProfile: mocks.getHospitalProfile,
  listHospitalActivity: mocks.listHospitalActivity,
  listAllHospitalDoctors: mocks.listAllHospitalDoctors,
  listAllHospitalResources: mocks.listAllHospitalResources,
}));

vi.mock('../../services/hospitalService', () => ({
  listHospitalDoctorInvitations: mocks.listHospitalDoctorInvitations,
  listHospitalDoctorRequests: mocks.listHospitalDoctorRequests,
}));

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getHospitalProfile.mockResolvedValue({
    name: 'QA Hospital',
    status: 'approved',
    hospital_type: 'Private',
    city: 'Delhi',
  });
  mocks.listHospitalActivity.mockResolvedValue([]);
  mocks.listAllHospitalDoctors.mockResolvedValue({ count: 1, results: [{ id: 1 }] });
  mocks.listAllHospitalResources.mockImplementation(async (_id, resource) => ({
    count: 2,
    results: resource === 'departments'
      ? [{ is_active: true }, { is_active: false }]
      : resource === 'facilities'
        ? [{ is_active: true, availability: 'available' }, { is_active: true, availability: 'unavailable' }]
        : resource === 'services'
          ? [{ is_active: true, is_available: true }, { is_active: false, is_available: true }]
          : [{ is_active: true, is_available: true }],
  }));
  mocks.listHospitalDoctorRequests.mockResolvedValue({ count: 2, next: null, results: [] });
  mocks.listHospitalDoctorInvitations.mockResolvedValue({ count: 3, next: null, results: [] });
});

function renderDashboard() {
  return render(<MemoryRouter><HospitalDashboardPage /></MemoryRouter>);
}

describe('hospital admin dashboard', () => {
  it('uses live API collections to compute displayed statistics', async () => {
    renderDashboard();
    expect(await screen.findByText('QA Hospital')).toBeTruthy();
    expect(await screen.findByText('Verified affiliated doctors')).toBeTruthy();
    expect(screen.getByText('2 / 3')).toBeTruthy();
    expect(mocks.listHospitalDoctorRequests).toHaveBeenCalledWith(
      3,
      { status: 'pending', page_size: 1 },
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('keeps failed statistics distinct from zero and retries API requests', async () => {
    mocks.listAllHospitalResources
      .mockRejectedValueOnce(new Error('resource service unavailable'))
      .mockImplementation(async (_id, resource) => ({
        count: 1,
        results: resource === 'departments' ? [{ is_active: true }] : [],
      }));
    renderDashboard();

    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(mocks.listAllHospitalResources).toHaveBeenCalledTimes(8));
    expect(screen.queryByText('Could not load this statistic.')).toBeNull();
  });
});
