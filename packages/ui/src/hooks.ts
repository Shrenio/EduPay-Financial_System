import { useCallback, useEffect, useState } from 'react';
import { PortalSession } from './supabase';

/** Manages sidebar active section and responsive mobile drawer state. */
export function useSidebar<T extends string>(initialSection: T) {
  const [section, setSection] = useState<T>(initialSection);
  const [navOpen, setNavOpen] = useState(false);

  const selectSection = useCallback((next: T) => {
    setSection(next);
    setNavOpen(false);
  }, []);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navOpen]);

  return {
    section,
    setSection: selectSection,
    navOpen,
    openNav: () => setNavOpen(true),
    closeNav: () => setNavOpen(false),
    toggleNav: () => setNavOpen((v) => !v),
  };
}

/** Standardizes async button loading & error handling across all portals. */
export function useButtonAction<TArgs extends unknown[], TRes>(
  fn: (...args: TArgs) => Promise<TRes>
) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (...args: TArgs): Promise<TRes | undefined> => {
      setError(null);
      setLoading(true);
      try {
        return await fn(...args);
      } catch (e: unknown) {
        setError(e instanceof Error ? e.message : 'Action failed');
        return undefined;
      } finally {
        setLoading(false);
      }
    },
    [fn]
  );

  return { loading, error, setError, run };
}

/** Persists portal JWT session in sessionStorage. */
export function usePortalSession(storageKey: string) {
  const [session, setSession] = useState<PortalSession | null>(() => {
    const raw = sessionStorage.getItem(storageKey);
    return raw ? JSON.parse(raw) : null;
  });

  const saveSession = useCallback(
    (s: PortalSession) => {
      sessionStorage.setItem(storageKey, JSON.stringify(s));
      setSession(s);
    },
    [storageKey]
  );

  const logout = useCallback(() => {
    sessionStorage.removeItem(storageKey);
    setSession(null);
  }, [storageKey]);

  return { session, saveSession, logout };
}
