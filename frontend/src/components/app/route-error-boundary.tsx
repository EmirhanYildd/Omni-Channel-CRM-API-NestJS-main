import { isRouteErrorResponse, useLocation, useNavigate, useRouteError } from 'react-router-dom';
import { Button } from '@/components/ui/button';

function getErrorCopy(error: unknown) {
  if (isRouteErrorResponse(error)) {
    return {
      title: `${error.status} ${error.statusText || 'Page error'}`,
      description:
        typeof error.data === 'string'
          ? error.data
          : 'The requested page returned an unexpected response.',
      debug:
        typeof error.data === 'string'
          ? error.data
          : JSON.stringify(error.data ?? null, null, 2),
    };
  }

  if (error instanceof Error) {
    const isDynamicImportError = /Failed to fetch dynamically imported module/i.test(
      error.message,
    );

    return {
      title: isDynamicImportError ? 'Page module could not be loaded' : 'Unexpected application error',
      description: isDynamicImportError
        ? 'A route chunk failed to load. In development this usually happens after hot updates or when the dev server needs a refresh.'
        : 'The current route threw an unexpected error while rendering.',
      debug: error.message,
    };
  }

  return {
    title: 'Unexpected application error',
    description: 'The current route failed in an unexpected way.',
    debug: typeof error === 'string' ? error : JSON.stringify(error ?? null, null, 2),
  };
}

export function RouteErrorBoundary() {
  const error = useRouteError();
  const navigate = useNavigate();
  const location = useLocation();
  const copy = getErrorCopy(error);

  return (
    <div className="page-grid">
      <div className="table-card stack-tight">
        <div className="stack-tight">
          <h1 className="card-title">{copy.title}</h1>
          <p className="card-copy">{copy.description}</p>
          <p className="helper-text">Route: {location.pathname}</p>
        </div>

        {import.meta.env.DEV ? (
          <pre className="helper-text" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
            {copy.debug}
          </pre>
        ) : null}

        <div className="people-modal-actions">
          <Button type="button" variant="ghost" onClick={() => navigate('/dashboard')}>
            Go to dashboard
          </Button>
          <Button
            type="button"
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload page
          </Button>
        </div>
      </div>
    </div>
  );
}
