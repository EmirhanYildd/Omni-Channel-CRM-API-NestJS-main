import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/app/toast-provider';
import type { ActionStatusState } from '@/components/app/action-status';
import { getApiErrorMessage } from '@/lib/errors/api-error';

export function useActionFeedback() {
  const { pushToast } = useToast();
  const [statusMap, setStatusMap] = useState<Record<string, ActionStatusState | null>>({});
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const statusTimerRef = useRef<Map<string, number>>(new Map());

  const setStatus = useCallback((scope: string, status: ActionStatusState | null) => {
    setStatusMap((current) => ({ ...current, [scope]: status }));
  }, []);

  const clearStatus = useCallback(
    (scope: string) => {
      const timerId = statusTimerRef.current.get(scope);
      if (timerId) {
        window.clearTimeout(timerId);
        statusTimerRef.current.delete(scope);
      }

      setStatus(scope, null);
    },
    [setStatus],
  );

  const scheduleStatusClear = useCallback(
    (scope: string, delayMs = 2400) => {
      const existingTimerId = statusTimerRef.current.get(scope);
      if (existingTimerId) {
        window.clearTimeout(existingTimerId);
      }

      const timerId = window.setTimeout(() => {
        setStatus(scope, null);
        statusTimerRef.current.delete(scope);
      }, delayMs);

      statusTimerRef.current.set(scope, timerId);
    },
    [setStatus],
  );

  const flashHighlight = useCallback((id: string) => {
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }

    setHighlightedId(id);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId(null);
      highlightTimerRef.current = null;
    }, 2600);
  }, []);

  const reportSuccess = useCallback(
    ({
      scope,
      title,
      description,
      statusMessage,
      highlightId,
    }: {
      scope?: string;
      title: string;
      description?: string;
      statusMessage?: string;
      highlightId?: string;
    }) => {
      pushToast({
        title,
        description,
        tone: 'success',
      });

      if (scope && statusMessage) {
        setStatus(scope, { tone: 'success', message: statusMessage });
        scheduleStatusClear(scope);
      }

      if (highlightId) {
        flashHighlight(highlightId);
      }
    },
    [flashHighlight, pushToast, setStatus],
  );

  const reportError = useCallback(
    ({
      scope,
      title,
      error,
      fallbackMessage,
    }: {
      scope?: string;
      title: string;
      error: unknown;
      fallbackMessage: string;
    }) => {
      const message = getApiErrorMessage(error, fallbackMessage);

      pushToast({
        title,
        description: message,
        tone: 'error',
        durationMs: 5000,
      });

      if (scope) {
        clearStatus(scope);
        setStatus(scope, { tone: 'error', message });
      }
    },
    [clearStatus, pushToast, setStatus],
  );

  const reportPending = useCallback(
    (scope: string, message: string) => {
      clearStatus(scope);
      setStatus(scope, { tone: 'pending', message });
    },
    [clearStatus, setStatus],
  );

  const reportInfo = useCallback(
    ({
      scope,
      title,
      description,
      statusMessage,
      tone = 'info',
    }: {
      scope?: string;
      title: string;
      description?: string;
      statusMessage?: string;
      tone?: 'info' | 'warning';
    }) => {
      pushToast({
        title,
        description,
        tone,
      });

      if (scope && statusMessage) {
        clearStatus(scope);
        setStatus(scope, { tone: 'info', message: statusMessage });
      }
    },
    [clearStatus, pushToast, setStatus],
  );

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) {
        window.clearTimeout(highlightTimerRef.current);
      }

      statusTimerRef.current.forEach((timerId) => {
        window.clearTimeout(timerId);
      });
      statusTimerRef.current.clear();
    };
  }, []);

  return {
    highlightedId,
    reportError,
    reportInfo,
    reportPending,
    reportSuccess,
    clearStatus,
    setStatus,
    statusMap,
  };
}
