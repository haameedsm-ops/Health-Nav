import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import SearchPage from './SearchPage';

const mocks = vi.hoisted(() => ({
  listHospitals: vi.fn(),
  listDoctors: vi.fn(),
  retryDepartments: vi.fn(),
  retryFilterOptions: vi.fn(),
}));

vi.mock('../../services/hospitalService', () => ({
  listHospitals: mocks.listHospitals,
}));

vi.mock('../../services/doctorService', () => ({
  listDoctors: mocks.listDoctors,
}));

vi.mock('../../hooks/usePublicDepartments', () => ({
  default: () => ({ departments: [], error: '', retry: mocks.retryDepartments }),
}));

vi.mock('../../hooks/usePublicHospitalFilterOptions', () => ({
  default: () => ({
    types: [],
    facilities: [],
    isLoading: false,
    error: '',
    retry: mocks.retryFilterOptions,
  }),
}));

vi.mock('../../auth/useAuth', () => ({
  default: () => ({ user: null }),
}));

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listDoctors.mockResolvedValue({ count: 0, results: [] });
});

function renderSearchPage() {
  return render(
    <MemoryRouter initialEntries={['/search?q=clinic&city=Delhi&department=Cardiology&type=Private']}>
      <Routes>
        <Route path="/search" element={<SearchPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

const hospitalResponse = {
  count: 1,
  next: null,
  previous: null,
  results: [{
    id: 17,
    name: 'Central City Hospital',
    type: 'Private',
    city: 'Delhi',
    description: 'Cardiology and emergency care',
    departments: ['Cardiology'],
    facilities: ['Emergency'],
  }],
};

describe('public hospital search page', () => {
  it('renders API hospital data and maps URL filters into the search request', async () => {
    mocks.listHospitals.mockResolvedValue(hospitalResponse);
    renderSearchPage();

    expect(await screen.findByRole('heading', { name: 'Central City Hospital' })).toBeTruthy();
    expect(screen.getByText((_, element) => element?.textContent === '1 hospital found')).toBeTruthy();
    await waitFor(() => {
      expect(mocks.listHospitals).toHaveBeenCalledWith(
        expect.objectContaining({
          q: 'clinic',
          city: 'Delhi',
          department: ['Cardiology'],
          type: ['Private'],
          page: 1,
        }),
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });
  });

  it('distinguishes an empty API result from an API error and retries the failed request', async () => {
    mocks.listHospitals
      .mockRejectedValueOnce(new Error('temporary network failure'))
      .mockResolvedValueOnce({ ...hospitalResponse, count: 0, results: [] });
    renderSearchPage();

    const retry = await screen.findByRole('button', { name: 'Retry hospital search' });
    fireEvent.click(retry);

    expect(await screen.findByText('No hospitals found')).toBeTruthy();
    expect(mocks.listHospitals).toHaveBeenCalledTimes(2);
  });
});
