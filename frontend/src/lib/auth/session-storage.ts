import type { AuthSession } from '@/lib/auth/types';

const SESSION_KEY = 'omni-crm.session';

export function getStoredSession() {
  const raw = window.localStorage.getItem(SESSION_KEY);

  if (!raw) {
    return null as AuthSession | null;
  }

  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    window.localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export function setStoredSession(session: AuthSession) {
  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearStoredSession() {
  window.localStorage.removeItem(SESSION_KEY);
}
