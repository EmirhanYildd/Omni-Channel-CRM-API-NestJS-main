import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/app/toast-provider';

type PendingDelete<T> = {
  payload: T;
  timerId: number;
  toastId: string;
};

export function useUndoableDelete<T extends { id: string }>({
  delayMs = 5000,
  onCommit,
  onCommitError,
  onUndo,
}: {
  delayMs?: number;
  onCommit: (payload: T) => Promise<void>;
  onCommitError?: (error: unknown, payload: T) => void;
  onUndo?: (payload: T) => void;
}) {
  const { dismissToast, pushToast } = useToast();
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const pendingRef = useRef<Map<string, PendingDelete<T>>>(new Map());

  const clearPending = useCallback(
    (id: string) => {
      const pending = pendingRef.current.get(id);
      if (!pending) {
        return null;
      }

      window.clearTimeout(pending.timerId);
      dismissToast(pending.toastId);
      pendingRef.current.delete(id);
      setPendingIds((current) => current.filter((currentId) => currentId !== id));

      return pending.payload;
    },
    [dismissToast],
  );

  const undoDelete = useCallback(
    (id: string) => {
      const payload = clearPending(id);
      if (payload) {
        onUndo?.(payload);
      }
    },
    [clearPending, onUndo],
  );

  const scheduleDelete = useCallback(
    (payload: T, label: string) => {
      if (pendingRef.current.has(payload.id)) {
        return;
      }

      setPendingIds((current) => [...current, payload.id]);

      const toastId = pushToast({
        title: `${label} will be archived`,
        description: 'Undo is available for a few seconds.',
        tone: 'warning',
        durationMs: delayMs,
        action: {
          label: 'Undo',
          onClick: () => undoDelete(payload.id),
        },
      });

      const timerId = window.setTimeout(async () => {
        pendingRef.current.delete(payload.id);
        setPendingIds((current) => current.filter((currentId) => currentId !== payload.id));

        try {
          await onCommit(payload);
        } catch (error) {
          onCommitError?.(error, payload);
        }
      }, delayMs);

      pendingRef.current.set(payload.id, {
        payload,
        timerId,
        toastId,
      });
    },
    [delayMs, onCommit, onCommitError, pushToast, undoDelete],
  );

  useEffect(() => {
    return () => {
      pendingRef.current.forEach((pending) => {
        window.clearTimeout(pending.timerId);
        dismissToast(pending.toastId);
      });
      pendingRef.current.clear();
    };
  }, [dismissToast]);

  return {
    pendingIds,
    scheduleDelete,
    undoDelete,
  };
}
