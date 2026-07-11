import { useEffect, useState } from 'react';
import { useBeforeUnload, useBlocker } from 'react-router-dom';

export function useUnsavedChangesGuard(enabled: boolean) {
  const blocker = useBlocker(enabled);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const isOpen = blocker.state === 'blocked' || pendingAction !== null;

  useBeforeUnload(
    (event) => {
      if (!enabled) {
        return;
      }

      event.preventDefault();
      event.returnValue = '';
    },
    { capture: true },
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') {
      return;
    }
  }, [blocker.state]);

  const request = (action: () => void) => {
    if (!enabled) {
      action();
      return;
    }

    setPendingAction(() => action);
  };

  const confirm = () => {
    if (pendingAction) {
      const action = pendingAction;
      setPendingAction(null);
      action();
      return;
    }

    if (blocker.state === 'blocked') {
      blocker.proceed();
    }
  };

  const cancel = () => {
    setPendingAction(null);

    if (blocker.state === 'blocked') {
      blocker.reset();
    }
  };

  return {
    isOpen,
    request,
    confirm,
    cancel,
  };
}
