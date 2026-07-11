import { useMemo } from 'react';
import { useAuth } from '@/lib/auth/auth-context';

export function useWorkspaceQueryScope() {
  const { session } = useAuth();

  const activeCompanyId = session?.user.activeCompanyId ?? session?.company?.id ?? null;
  const userId = session?.user.id ?? null;
  const queryScope = userId && activeCompanyId ? `${userId}:${activeCompanyId}` : null;

  return useMemo(
    () => ({
      session,
      userId,
      activeCompanyId,
      queryScope,
      enabled: Boolean(session?.accessToken && activeCompanyId && userId),
    }),
    [activeCompanyId, queryScope, session, userId],
  );
}
