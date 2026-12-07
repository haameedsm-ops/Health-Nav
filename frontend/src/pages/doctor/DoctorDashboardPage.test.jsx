import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DoctorDashboardPage from './DoctorDashboardPage';

const mocks = vi.hoisted(() => ({
  getMyDoctorProfile: vi.fn(),
  getMyDoctorStatus: vi.fn(),
  listAllMyAffiliations: vi.fn(),
}));

vi.mock('../../services/doctorPortalService', () => mocks);

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getMyDoctorProfile.mockResolvedValue({
    id: 8,
    display_name: 'Dr Ada Example',
    qualifications: 'MBBS',
    specialization: 'Cardiology',
    experience_years: 9,
  });
  mocks.getMyDoctorStatus.mockResolvedValue({ verification_status: 'approved' });
  mocks.listAllMyAffiliations.mockResolvedValue({
    count: 1,
    results: [{ id: 4, hospital_name: 'City Hospital', city: 'Delhi', status: 'pending', is_active: true }],
  });
});

function renderDashboard() {
  return render(<MemoryRouter><DoctorDashboardPage /></MemoryRouter>);
}

describe('doctor dashboard', () => {
  it('loads doctor profile and affiliation data from the mocked API', async () => {
    renderDashboard();
    expect(await screen.findByText('Dr Ada Example')).toBeTruthy();
    expect(screen.getByText('City Hospital')).toBeTruthy();
    expect(screen.getByText('pending')).toBeTruthy();
    expect(screen.getAllByText('Verified').length).toBeGreaterThan(0);
  });

  it('shows an API error and retries the dashboard load', async () => {
    mocks.getMyDoctorProfile
      .mockRejectedValueOnce(new Error('temporarily unavailable'))
      .mockResolvedValueOnce({
        id: 8,
        display_name: 'Dr Ada Example',
        qualifications: 'MBBS',
        specialization: 'Cardiology',
        experience_years: 9,
      });
    renderDashboard();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Dr Ada Example')).toBeTruthy();
    await waitFor(() => expect(mocks.getMyDoctorProfile).toHaveBeenCalledTimes(2));
  });
});
