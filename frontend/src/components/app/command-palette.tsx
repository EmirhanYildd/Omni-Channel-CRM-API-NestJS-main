import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import {
  ArrowRightIcon,
  BuildingIcon,
  CloseIcon,
  DealIcon,
  SearchIcon,
  UsersIcon,
} from '@/components/ui/icons';
import { searchAll, type SearchResults } from '@/features/search/api/search-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';

type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type PaletteItem = {
  key: string;
  title: string;
  description: string;
  route: string;
  state?: Record<string, unknown>;
  icon: JSX.Element;
  section: string;
};

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const normalizedQuery = deferredQuery.trim();

  const searchQuery = useQuery({
    queryKey: ['command-palette-search', queryScope, normalizedQuery],
    queryFn: () => searchAll(normalizedQuery),
    enabled: open && enabled && normalizedQuery.length >= 2,
  });

  const paletteItems = useMemo(
    () => buildPaletteItems(searchQuery.data, normalizedQuery),
    [normalizedQuery, searchQuery.data],
  );

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);

    return () => window.clearTimeout(timeoutId);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onOpenChange(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onOpenChange, open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [normalizedQuery, searchQuery.data]);

  const groupedItems = useMemo(() => {
    const groups = new Map<string, PaletteItem[]>();

    paletteItems.forEach((item) => {
      if (!groups.has(item.section)) {
        groups.set(item.section, []);
      }

      groups.get(item.section)?.push(item);
    });

    return Array.from(groups.entries());
  }, [paletteItems]);

  const handleSelect = (item: PaletteItem) => {
    onOpenChange(false);
    navigate(item.route, item.state ? { state: item.state } : undefined);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) => Math.min(current + 1, Math.max(paletteItems.length - 1, 0)));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const activeItem = paletteItems[activeIndex];

      if (activeItem) {
        handleSelect(activeItem);
        return;
      }

      if (normalizedQuery) {
        onOpenChange(false);
        navigate('/search', { state: { initialQuery: normalizedQuery } });
      }
    }
  };

  if (!open) {
    return null;
  }

  return createPortal(
    <div
      className="command-palette-backdrop"
      onClick={() => onOpenChange(false)}
      role="presentation"
    >
      <div
        className="command-palette"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Global search"
      >
        <div className="command-palette-head">
          <label className="command-palette-search">
            <SearchIcon className="command-palette-search-icon" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Search people, deals, accounts..."
              className="command-palette-input"
            />
          </label>

          <button
            type="button"
            className="modal-close"
            onClick={() => onOpenChange(false)}
            aria-label="Close command palette"
          >
            <CloseIcon className="button-icon" />
          </button>
        </div>

        <div className="command-palette-body">
          {normalizedQuery.length < 2 ? (
            <div className="command-palette-empty">
              <strong>Start typing to search across contacts, deals, and accounts.</strong>
              <p className="helper-text">
                Use arrow keys to move, Enter to open, and Esc to close.
              </p>
            </div>
          ) : !enabled ? (
            <div className="command-palette-empty">
              <strong>Preparing workspace search...</strong>
            </div>
          ) : searchQuery.isLoading ? (
            <div className="command-palette-empty">
              <strong>Searching workspace…</strong>
            </div>
          ) : paletteItems.length ? (
            <>
              {groupedItems.map(([section, items]) => (
                <div key={section} className="command-palette-group">
                  <p className="command-palette-group-title">{section}</p>
                  <div className="command-palette-group-items">
                    {items.map((item) => {
                      const absoluteIndex = paletteItems.findIndex(
                        (candidate) => candidate.key === item.key,
                      );

                      return (
                        <button
                          key={item.key}
                          type="button"
                          className={`command-palette-item${absoluteIndex === activeIndex ? ' command-palette-item-active' : ''}`}
                          onMouseEnter={() => setActiveIndex(absoluteIndex)}
                          onClick={() => handleSelect(item)}
                        >
                          <span className="command-palette-item-icon">{item.icon}</span>
                          <span className="command-palette-item-copy">
                            <strong>{item.title}</strong>
                            <span>{item.description}</span>
                          </span>
                          <ArrowRightIcon className="command-palette-item-arrow" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="command-palette-footer">
                <Button
                  variant="ghost"
                  onClick={() => {
                    onOpenChange(false);
                    navigate('/search', { state: { initialQuery: normalizedQuery } });
                  }}
                >
                  View full search results
                </Button>
              </div>
            </>
          ) : (
            <div className="command-palette-empty">
              <strong>No results found.</strong>
              <p className="helper-text">
                Try another name, email, company, or open the full search page.
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  onOpenChange(false);
                  navigate('/search', { state: { initialQuery: normalizedQuery } });
                }}
              >
                Open full search
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function buildPaletteItems(data: SearchResults | undefined, query: string): PaletteItem[] {
  if (!query.trim()) {
    return [];
  }

  const items: PaletteItem[] = [];

  (data?.contacts?.items ?? []).forEach((item, index) => {
    items.push({
      key: `contact-${String(item.id ?? index)}`,
      title: String(item.name ?? item.email ?? 'Contact'),
      description: String(item.email ?? item.phone ?? 'Open contact record'),
      route: '/people',
      state: { openEntityId: item.id, openEntityType: 'person' },
      icon: <UsersIcon className="command-palette-item-svg" />,
      section: 'Contacts',
    });
  });

  (data?.deals?.items ?? []).forEach((item, index) => {
    items.push({
      key: `deal-${String(item.id ?? index)}`,
      title: String(item.title ?? item.name ?? 'Deal'),
      description: String(item.customerName ?? item.customerId ?? 'Open deal board'),
      route: '/deals',
      state: { openEntityId: item.id, openEntityType: 'deal' },
      icon: <DealIcon className="command-palette-item-svg" />,
      section: 'Deals',
    });
  });

  (data?.customers?.items ?? []).forEach((item, index) => {
    items.push({
      key: `customer-${String(item.id ?? index)}`,
      title: String(item.name ?? item.email ?? 'Account'),
      description: String(item.email ?? item.phone ?? 'Open account list'),
      route: '/customers',
      icon: <BuildingIcon className="command-palette-item-svg" />,
      section: 'Accounts',
    });
  });

  return items;
}
