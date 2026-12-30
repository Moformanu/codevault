import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import type { SessionConfig } from '../lib/quizBuilder';
import { useSessionStore } from '../store/sessionStore';
import { useUIStore } from '../store/uiStore';

export function useLaunchQuiz() {
  const navigate = useNavigate();
  const start = useSessionStore((state) => state.start);
  const loading = useSessionStore((state) => state.loading);
  const error = useSessionStore((state) => state.error);
  const pushToast = useUIStore((state) => state.pushToast);

  const launch = useCallback(
    async (config: SessionConfig) => {
      const ok = await start(config);
      if (ok) {
        navigate('/quiz');
      } else {
        const message = useSessionStore.getState().error;
        if (message) pushToast({ title: 'Could not start that run', message, variant: 'error' }, 5200);
      }
      return ok;
    },
    [navigate, pushToast, start],
  );

  return { launch, loading, error };
}
