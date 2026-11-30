import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from './api';

/** Fetch now, then every `intervalMs` while the tab is visible. Out-of-order responses are dropped. */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const applied = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const d = await fetcherRef.current();
      if (mine > applied.current) { applied.current = mine; setData(d); }
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Unexpected error');
    } finally {
      setLoading(false);
    }
  }, []);

  /** Apply a fresher snapshot returned by a mutation, invalidating any older in-flight poll. */
  const setFresh = useCallback((d: T) => { const mine = ++seq.current; applied.current = mine; setData(d); setError(null); }, []);

  useEffect(() => {
    refresh();
    const tick = () => { if (!document.hidden) refresh(); };
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [refresh, intervalMs]);

  return { data, error, loading, refresh, setFresh };
}
