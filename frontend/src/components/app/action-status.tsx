type ActionStatusTone = 'success' | 'error' | 'pending' | 'info';

export type ActionStatusState = {
  tone: ActionStatusTone;
  message: string;
};

export function ActionStatus({
  status,
}: {
  status?: ActionStatusState | null;
}) {
  if (!status) {
    return null;
  }

  return (
    <div className={`action-status action-status-${status.tone}`}>
      {status.message}
    </div>
  );
}
