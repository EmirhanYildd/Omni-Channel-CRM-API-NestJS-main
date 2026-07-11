import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import {
  clearStoredSession,
  getStoredSession,
  setStoredSession,
} from '@/lib/auth/session-storage';
import type { AuthSession } from '@/lib/auth/types';
import { getMe } from '@/features/auth/api/auth-api';
import { queryClient } from '@/lib/query/query-client';

type AuthContextValue = {
  session: AuthSession | null;
  isBootstrapping: boolean;
  isAuthenticated: boolean;
  setSession: (session: AuthSession) => void;
  clearSession: () => void;
  refreshSession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function getSessionScope(session: AuthSession | null) {
  if (!session?.accessToken) {
    return null;
  }

  return [
    session.user.id,
    session.user.activeCompanyId ?? session.company?.id ?? 'no-company',
  ].join(':');
}

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSessionState] = useState<AuthSession | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);

  const setSession = useCallback((nextSession: AuthSession) => {
    setSessionState((currentSession) => {
      const currentScope = getSessionScope(currentSession);
      const nextScope = getSessionScope(nextSession);

      if (currentScope !== nextScope) {
        queryClient.clear();
      }

      return nextSession;
    });
    setStoredSession(nextSession);
  }, []);

  const clearSession = useCallback(() => {
    setSessionState(null);
    clearStoredSession();
    queryClient.clear();
  }, []);

  const refreshSession = useCallback(async () => {
    const stored = getStoredSession();

    if (!stored?.accessToken) {
      clearSession();
      return;
    }

    const payload = await getMe(stored.accessToken);

    setSession({
      ...stored,
      user: payload.user,
      company: payload.company,
      memberships: payload.memberships,
      roles: payload.roles,
      onboarding: payload.onboarding,
    });
  }, [clearSession, setSession]);

  useEffect(() => {
    const stored = getStoredSession();

    if (!stored) {
      setIsBootstrapping(false);
      return;
    }

    setSessionState(stored);

    void refreshSession()
      .catch(() => {
        clearSession();
      })
      .finally(() => {
        setIsBootstrapping(false);
      });
  }, [clearSession, refreshSession]);

  useEffect(() => {
    if (session) {
      setStoredSession(session);
    }
  }, [session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isBootstrapping,
      isAuthenticated: Boolean(session?.accessToken),
      setSession,
      clearSession,
      refreshSession,
    }),
    [clearSession, isBootstrapping, refreshSession, session, setSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.');
  }

  return context;
}
