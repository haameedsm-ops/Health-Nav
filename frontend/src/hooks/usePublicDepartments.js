import { useEffect, useState } from 'react';
import { listPublicDepartments } from '../services/hospitalService';
import { getApiErrorMessage } from '../services/apiErrors';

export default function usePublicDepartments() {
  const [retryCount, setRetryCount] = useState(0);
  const [state, setState] = useState({
    departments: [],
    isLoading: true,
    error: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    listPublicDepartments({ signal: controller.signal })
      .then((departments) => {
        if (active) setState({ departments, isLoading: false, error: '' });
      })
      .catch((error) => {
        if (!active || controller.signal.aborted) return;
        setState({
          departments: [],
          isLoading: false,
          error: getApiErrorMessage(error, 'Unable to load departments. Please try again.'),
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
