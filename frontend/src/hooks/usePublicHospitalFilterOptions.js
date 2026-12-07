import { useEffect, useState } from 'react';
import { getApiErrorMessage } from '../services/apiErrors';
import { getPublicHospitalFilterOptions } from '../services/hospitalService';

export default function usePublicHospitalFilterOptions() {
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState({
    types: [],
    facilities: [],
    isLoading: true,
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    getPublicHospitalFilterOptions({ signal: controller.signal })
      .then(({ types, facilities }) => {
        if (active) setState({ types, facilities, isLoading: false, error: '' });
      })
      .catch((requestError) => {
        if (!active || controller.signal.aborted) return;
        setState({
          types: [],
          facilities: [],
          isLoading: false,
          error: getApiErrorMessage(requestError, 'Unable to load hospital filter options. Please try again.'),
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [retryCount]);

  const retry = () => {
    setState((current) => ({ ...current, isLoading: true, error: '' }));
    setRetryCount((current) => current + 1);
  };

  return { ...state, retry };
}
