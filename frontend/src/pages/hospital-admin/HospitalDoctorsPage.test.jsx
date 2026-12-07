import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import HospitalDoctorsPage from './HospitalDoctorsPage';

const mocks = vi.hoisted(() => ({
  listAllHospitalDoctors: vi.fn(),
  cancelHospitalDoctorInvitation: vi.fn(),
  createHospitalDoctorInvitation: vi.fn(),
  listAllHospitalDoctorInvitations: vi.fn(),
  requestHospitalAffiliationEnd: vi.fn(),
  respondToHospitalAffiliationEnd: vi.fn(),
  searchHospitalDoctors: vi.fn(),
}));

vi.mock('../../context/useHospitalAdmin', () => ({
  default: () => ({
    hospitalId: 3,
    hospital: { hospital_id: 3, hospital_status: 'approved' },
  }),
}));

vi.mock('../../services/hospitalAdminService', () => ({
  listAllHospitalDoctors: mocks.listAllHospitalDoctors,
}));

vi.mock('../../services/hospitalService', () => ({
  cancelHospitalDoctorInvitation: mocks.cancelHospitalDoctorInvitation,
  createHospitalDoctorInvitation: mocks.createHospitalDoctorInvitation,
  listAllHospitalDoctorInvitations: mocks.listAllHospitalDoctorInvitations,
  requestHospitalAffiliationEnd: mocks.requestHospitalAffiliationEnd,
  respondToHospitalAffiliationEnd: mocks.respondToHospitalAffiliationEnd,
  searchHospitalDoctors: mocks.searchHospitalDoctors,
}));

vi.mock('../../components/hospital-admin/HospitalDoctorListingsPanel', () => ({
  default: () => null,
}));

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listAllHospitalDoctors.mockResolvedValue({ count: 0, results: [] });
  mocks.searchHospitalDoctors.mockResolvedValue({ count: 1, results: [{
    id: 21,
    display_name: 'Dr Ada Example',
    specialization: 'Cardiology',
    qualifications: 'MBBS',
    experience_years: 9,
  }] });
  mocks.listAllHospitalDoctorInvitations.mockResolvedValue({ count: 0, results: [] });
  mocks.createHospitalDoctorInvitation.mockResolvedValue({ id: 91, email_notification_sent: true });
});

describe('hospital doctor directory and invitations', () => {
  it('renders eligible API doctors and sends an invitation through the mocked action', async () => {
    render(<HospitalDoctorsPage />);

    expect(await screen.findByRole('heading', { name: 'Dr Ada Example' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));

    expect(await screen.findByText(/Invitation sent to Dr Ada Example/)).toBeTruthy();
    expect(mocks.createHospitalDoctorInvitation).toHaveBeenCalledWith(3, {
      doctor: 21,
      designation: '',
      message: '',
    });
    await waitFor(() => expect(mocks.listAllHospitalDoctorInvitations).toHaveBeenCalledTimes(2));
  });

  it('renders an empty directory when the API returns no eligible doctors', async () => {
    mocks.searchHospitalDoctors.mockResolvedValue({ count: 0, results: [] });
    render(<HospitalDoctorsPage />);

    expect(await screen.findByText('No verified doctors found')).toBeTruthy();
  });
});
