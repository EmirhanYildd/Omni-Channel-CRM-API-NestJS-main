import { Button } from '@/components/ui/button';

type PaginationControlsProps = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  itemLabel?: string;
  onPageChange: (page: number) => void;
};

export function PaginationControls({
  page,
  limit,
  total,
  totalPages,
  itemLabel = 'items',
  onPageChange,
}: PaginationControlsProps) {
  if (total <= limit || totalPages <= 1) {
    return null;
  }

  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  return (
    <div className="pagination-bar">
      <p className="helper-text">
        Showing {start}-{end} of {total} {itemLabel}
      </p>
      <div className="inline-actions">
        <Button
          type="button"
          variant="ghost"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </Button>
        <span className="pagination-page">
          Page {page} / {totalPages}
        </span>
        <Button
          type="button"
          variant="ghost"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </Button>
      </div>
    </div>
  );
}
