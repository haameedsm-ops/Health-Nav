import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PlatformDoctorVerificationsPage from './PlatformDoctorVerificationsPage';

const mocks = vi.hoisted(() => ({
  downloadPlatformDoctorVerificationDocument: vi.fn(),
  getPlatformDoctorVerification: vi.fn(),
  listPlatformDoctorVerifications: vi.fn(),
  resendPlatformDoctorActivation: vi.fn(),
  reviewPlatformDoctorVerification: vi.fn(),
}));

vi.mock('../../services/platformDoctorService', () => mocks);

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listPlatformDoctorVerifications.mockResolvedValue({
    count: 1,
    next: null,
    previous: null,
    results: [{
      id: 18,
      display_name: 'Dr Noor Example',
      email: 'noor@example.test',
      professional_category: 'modern_medicine',
      registration_number: 'REG-18',
      verification_status: 'pending',
      updated_at: '2026-12-01T10:00:00Z',
    }],
  });
  mocks.getPlatformDoctorVerification.mockResolvedValue({
    id: 18,
    display_name: 'Dr Noor Example',
    email: 'noor@example.test',
    professional_category: 'modern_medicine',
    qualifications: 'MBBS',
    specialization: 'Cardiology',
    registration_number: 'REG-18',
    issuing_council: 'Medical Council',
    experience_years: 8,
    verification_status: 'pending',
    verification_documents: [],
    verification_events: [],
  });
  mocks.reviewPlatformDoctorVerification.mockResolvedValue({
    id: 18,
    display_name: 'Dr Noor Example',
    verification_status: 'approved',
    activation_email_sent: true,
  });
});

describe('platform doctor verification workflow', () => {
  it('loads a real verification queue and refreshes it after a mocked approval', async () => {
    render(<PlatformDoctorVerificationsPage />);

    expect(await screen.findByText('REG-18')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    expect(await screen.findByText('Medical Council')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Approve credentials' }));

    expect(await screen.findByText(/Dr Noor Example verification status updated/)).toBeTruthy();
    expect(mocks.reviewPlatformDoctorVerification).toHaveBeenCalledWith(18, 'approve', '');
    await waitFor(() => expect(mocks.listPlatformDoctorVerifications).toHaveBeenCalledTimes(2));
  });

  it('renders an empty queue when the API returns no applications', async () => {
    mocks.listPlatformDoctorVerifications.mockResolvedValue({
      count: 0, next: null, previous: null, results: [],
    });
    render(<PlatformDoctorVerificationsPage />);
    expect(await screen.findByText('No applications found')).toBeTruthy();
  });
});
