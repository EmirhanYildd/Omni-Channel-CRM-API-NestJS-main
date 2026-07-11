import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/app/page-header';
import { searchAll } from '@/features/search/api/search-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { getApiErrorMessage } from '@/lib/errors/api-error';

export function SearchPage() {
  const location = useLocation();
  const { enabled } = useWorkspaceQueryScope();
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const searchMutation = useMutation({
    mutationFn: searchAll,
    onError: (error) => {
      setMessage(getApiErrorMessage(error, 'Search failed.'));
    },
  });

  const results = searchMutation.data;

  useEffect(() => {
    const initialQuery =
      typeof location.state === 'object' &&
      location.state &&
      'initialQuery' in location.state &&
      typeof location.state.initialQuery === 'string'
        ? location.state.initialQuery
        : '';

    if (!enabled || !initialQuery.trim()) {
      return;
    }

    setQuery(initialQuery);
    setMessage(null);
    searchMutation.mutate(initialQuery);
  }, [enabled, location.key]);

  return (
    <div className="page-grid">
      <PageHeader
        title="Unified Search"
        description="Cross-search customers, deals, and contacts from one endpoint."
      />

      <Card>
        <form
          className="inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (!enabled) {
              setMessage('Search is getting ready. Try again in a moment.');
              return;
            }

            if (!query.trim()) {
              setMessage('Enter a search query first.');
              return;
            }

            setMessage(null);
            searchMutation.mutate(query.trim());
          }}
        >
          <Input
            placeholder="Search by name, email, title, phone, or currency"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Button type="submit" disabled={searchMutation.isPending}>
            Search
          </Button>
        </form>

        {message ? <div className="helper-text">{message}</div> : null}
      </Card>

      <div className="page-grid page-grid-2">
        <SearchResultCard
          title="Customers"
          items={results?.customers?.items ?? []}
          total={results?.customers?.total ?? 0}
        />
        <SearchResultCard
          title="Deals"
          items={results?.deals?.items ?? []}
          total={results?.deals?.total ?? 0}
        />
      </div>

      <SearchResultCard
        title="Contacts"
        items={results?.contacts?.items ?? []}
        total={results?.contacts?.total ?? 0}
      />
    </div>
  );
}

function SearchResultCard({
  title,
  items,
  total,
}: {
  title: string;
  items: Array<Record<string, unknown>>;
  total: number;
}) {
  return (
    <Card>
      <div className="card-header">
        <div>
          <h2 className="card-title">{title}</h2>
          <p className="card-copy">Total matches: {total}</p>
        </div>
      </div>

      {items.length ? (
        <div className="list">
          {items.map((item, index) => (
            <div key={String(item.id ?? index)} className="list-item">
              <div className="stack-tight">
                <p className="list-item-title">
                  {String(item.name ?? item.title ?? item.firstName ?? item.id ?? '-')}
                </p>
                <pre className="helper-text code-block">{JSON.stringify(item, null, 2)}</pre>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">No results were returned for this section.</div>
      )}
    </Card>
  );
}
