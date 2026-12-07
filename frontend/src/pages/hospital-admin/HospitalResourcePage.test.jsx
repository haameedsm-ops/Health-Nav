import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import HospitalResourcePage from './HospitalResourcePage';

const mocks = vi.hoisted(() => ({
  listAllHospitalResources: vi.fn(),
  createHospitalResource: vi.fn(),
  updateHospitalResource: vi.fn(),
  deactivateHospitalResource: vi.fn(),
}));

vi.mock('../../context/useHospitalAdmin', () => ({
  default: () => ({
    hospitalId: 3,
    hospital: { hospital_id: 3, hospital_status: 'approved' },
  }),
}));

vi.mock('../../services/hospitalAdminService', () => ({
  listAllHospitalResources: mocks.listAllHospitalResources,
  createHospitalResource: mocks.createHospitalResource,
  updateHospitalResource: mocks.updateHospitalResource,
  deactivateHospitalResource: mocks.deactivateHospitalResource,
}));

vi.mock('../../services/hospitalService', () => ({
  listHospitalDoctorRequests: vi.fn(),
}));

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listAllHospitalResources.mockResolvedValue({ count: 0, results: [] });
});

describe('hospital resource management', () => {
  it('shows an empty state and validates required fields before any write', async () => {
    render(<HospitalResourcePage resource="departments" />);

    expect(await screen.findByText('No departments yet')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Add department' })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Department name is required.');
    expect(mocks.createHospitalResource).not.toHaveBeenCalled();
  });

  it('renders resource data from the Hospital Admin API', async () => {
    mocks.listAllHospitalResources.mockImplementation(async (_id, resource) => ({
      count: 1,
      results: resource === 'facilities'
        ? [{ id: 12, name: 'Emergency Unit', is_active: true, availability: 'available' }]
        : [],
    }));

    render(<HospitalResourcePage resource="facilities" />);
    expect(await screen.findByRole('heading', { name: 'Emergency Unit' })).toBeTruthy();
    expect(screen.getByText('available')).toBeTruthy();
  });
});
