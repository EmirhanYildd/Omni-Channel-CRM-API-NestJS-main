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
  SearchIcon,
} from '@/components/ui/icons';

export type ComboboxOption = {
  value: string;
  label: string;
  description?: string;
  keywords?: string[];
  disabled?: boolean;
};

type ComboboxProps = {
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  readOnly?: boolean;
  allowClear?: boolean;
  className?: string;
  triggerClassName?: string;
  invalid?: boolean;
};

export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Select option',
  searchPlaceholder = 'Search options...',
  emptyLabel = 'No results found.',
  disabled = false,
  readOnly = false,
  allowClear = false,
  className,
  triggerClassName,
  invalid = false,
}: ComboboxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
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
      setActiveIndex(0);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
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

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleTriggerClick = () => {
    if (disabled || readOnly) {
      return;
    }

    setOpen((current) => !current);
  };

  const handleOptionSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery('');
  };

  const handleTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!disabled && !readOnly) {
        setOpen(true);
      }
    }
  };

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((current) =>
        Math.min(current + 1, Math.max(filteredOptions.length - 1, 0)),
      );
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const activeOption = filteredOptions[activeIndex];
      if (activeOption && !activeOption.disabled) {
        handleOptionSelect(activeOption.value);
      }
    }
  };

  return (
    <div ref={containerRef} className={cn('combobox', className)}>
      <button
        type="button"
        className={cn(
          'input combobox-trigger',
          invalid && 'input-invalid',
          triggerClassName,
        )}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <div className="combobox-trigger-copy">
          <span
            className={cn(
              'combobox-trigger-label',
              !selectedOption && 'combobox-trigger-label-placeholder',
            )}
          >
            {selectedOption?.label ?? placeholder}
          </span>
          {selectedOption?.description ? (
            <span className="combobox-trigger-description">
              {selectedOption.description}
            </span>
          ) : null}
        </div>
        <div className="combobox-trigger-actions">
          {allowClear && selectedOption && !readOnly ? (
            <span
              className="combobox-clear-action"
              onClick={(event) => {
                event.stopPropagation();
                onChange('');
              }}
              role="button"
              tabIndex={-1}
            >
              Clear
            </span>
          ) : null}
          <ChevronDownIcon className={cn('combobox-caret', open && 'combobox-caret-open')} />
        </div>
      </button>

      {open ? (
        <div className="combobox-menu">
          <label className="combobox-search">
            <SearchIcon className="combobox-search-icon" />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={searchPlaceholder}
              className="combobox-search-input"
            />
          </label>

          <div className="combobox-options" role="listbox">
            {filteredOptions.length ? (
              filteredOptions.map((option, index) => {
                const isSelected = option.value === value;
                const isActive = index === activeIndex;

                return (
                  <button
                    key={option.value}
                    type="button"
                    className={cn(
                      'combobox-option',
                      isActive && 'combobox-option-active',
                      isSelected && 'combobox-option-selected',
                    )}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => handleOptionSelect(option.value)}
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
