import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { cn } from '@/lib/utils/cn';
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  SearchIcon,
} from '@/components/ui/icons';
import type { ComboboxOption } from '@/components/ui/combobox';

type TagPickerProps = {
  options: ComboboxOption[];
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  readOnly?: boolean;
  invalid?: boolean;
};

export function TagPicker({
  options,
  values,
  onChange,
  placeholder = 'Select items',
  searchPlaceholder = 'Search items...',
  emptyLabel = 'No options found.',
  disabled = false,
  readOnly = false,
  invalid = false,
}: TagPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOptions = useMemo(
    () => options.filter((option) => values.includes(option.value)),
    [options, values],
  );

  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (!normalizedQuery) {
      return options;
    }

    return options.filter((option) => {
      const haystack = [
        option.label,
        option.description,
        ...(option.keywords ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return haystack.includes(normalizedQuery);
    });
  }, [options, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }

    const timeoutId = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 16);

    return () => window.clearTimeout(timeoutId);
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const toggleValue = (nextValue: string) => {
    if (values.includes(nextValue)) {
      onChange(values.filter((value) => value !== nextValue));
      return;
    }

    onChange([...values, nextValue]);
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!disabled && !readOnly) {
        setOpen(true);
      }
    }
  };

  return (
    <div ref={containerRef} className="tag-picker">
      <button
        type="button"
        className={cn('input tag-picker-trigger', invalid && 'input-invalid')}
        onClick={() => {
          if (!disabled && !readOnly) {
            setOpen((current) => !current);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <div className="tag-picker-values">
          {selectedOptions.length ? (
            selectedOptions.map((option) => (
              <span key={option.value} className="tag-picker-chip">
                {option.label}
                {!readOnly ? (
                  <span
                    className="tag-picker-chip-remove"
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleValue(option.value);
                    }}
                    role="button"
                    tabIndex={-1}
                  >
                    <CloseIcon className="tag-picker-chip-remove-icon" />
                  </span>
                ) : null}
              </span>
            ))
          ) : (
            <span className="tag-picker-placeholder">{placeholder}</span>
          )}
        </div>
        <ChevronDownIcon className={cn('combobox-caret', open && 'combobox-caret-open')} />
      </button>

      {open ? (
        <div className="combobox-menu">
          <label className="combobox-search">
            <SearchIcon className="combobox-search-icon" />
            <input
              ref={searchInputRef}
              className="combobox-search-input"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>

          <div className="combobox-options" role="listbox">
            {filteredOptions.length ? (
              filteredOptions.map((option) => {
                const isSelected = values.includes(option.value);

                return (
                  <button
                    key={option.value}
                    type="button"
                    className={cn(
                      'combobox-option',
                      isSelected && 'combobox-option-selected',
                    )}
                    onClick={() => toggleValue(option.value)}
                    disabled={option.disabled}
                  >
                    <div className="combobox-option-copy">
                      <span className="combobox-option-label">{option.label}</span>
                      {option.description ? (
                        <span className="combobox-option-description">
                          {option.description}
                        </span>
                      ) : null}
                    </div>
                    {isSelected ? <CheckIcon className="combobox-option-check" /> : null}
                  </button>
                );
              })
            ) : (
              <div className="combobox-empty">{emptyLabel}</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
