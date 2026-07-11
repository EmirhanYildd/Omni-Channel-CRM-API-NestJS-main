import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ActionStatus } from '@/components/app/action-status';
import { EmptyState } from '@/components/app/empty-state';
import { PaginationControls } from '@/components/app/pagination-controls';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/app/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import {
  createTag,
  listTags,
  removeTag,
  updateTag,
  type Tag,
} from '@/features/tags/api/tags-api';
import { DEFAULT_PAGE_SIZE } from '@/lib/api/pagination';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { useActionFeedback } from '@/lib/ui/use-action-feedback';
import { useUndoableDelete } from '@/lib/ui/use-undoable-delete';

export function TagsPage() {
  const queryClient = useQueryClient();
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const { highlightedId, reportError, reportInfo, reportPending, reportSuccess, statusMap } =
    useActionFeedback();
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [createForm, setCreateForm] = useState({ name: '', color: '#b65634' });
  const [editForm, setEditForm] = useState({ name: '', color: '' });

  const tagsQuery = useQuery({
    queryKey: ['tags', queryScope, page],
    queryFn: () => listTags({ page, limit: DEFAULT_PAGE_SIZE }),
    enabled,
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['tags'] });
  };

  const createMutation = useMutation({
    mutationFn: createTag,
    onMutate: () => {
      reportPending('create', 'Saving tag...');
    },
    onSuccess: async (tag) => {
      setCreateForm({ name: '', color: '#b65634' });
      setPage(1);
      setSelectedTagId(tag.id);
      reportSuccess({
        scope: 'create',
        title: 'Tag created',
        description: tag.name,
        statusMessage: 'Saved successfully.',
        highlightId: tag.id,
      });
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'create',
        title: 'Tag creation failed',
        error,
        fallbackMessage: 'Tag creation failed.',
      }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: { name?: string; color?: string } }) =>
      updateTag(id, input),
    onMutate: () => {
      reportPending('edit', 'Saving changes...');
    },
    onSuccess: async () => {
      if (selectedTagId) {
        reportSuccess({
          scope: 'edit',
          title: 'Tag updated',
          description: editForm.name,
          statusMessage: 'Saved successfully.',
          highlightId: selectedTagId,
        });
      }
      await invalidate();
    },
    onError: (error) =>
      reportError({
        scope: 'edit',
        title: 'Tag update failed',
        error,
        fallbackMessage: 'Tag update failed.',
      }),
  });

  const deleteMutation = useMutation({
    mutationFn: removeTag,
  });

  const { pendingIds: pendingDeleteIds, scheduleDelete } = useUndoableDelete<Tag>({
    onCommit: async (tag) => {
      await deleteMutation.mutateAsync(tag.id);
      if (selectedTagId === tag.id) {
        setSelectedTagId(null);
      }
      reportSuccess({
        title: 'Tag archived',
        description: tag.name,
      });
      await invalidate();
    },
    onCommitError: (error) =>
      reportError({
        scope: 'edit',
        title: 'Tag archive failed',
        error,
        fallbackMessage: 'Tag delete failed.',
      }),
    onUndo: (tag) => {
      setSelectedTagId(tag.id);
      reportInfo({
        title: 'Archive undone',
        description: `${tag.name} is still active.`,
      });
      reportSuccess({
        scope: 'edit',
        title: 'Tag restored',
        description: tag.name,
        statusMessage: 'Delete canceled.',
        highlightId: tag.id,
      });
    },
  });

  const visibleTags = (tagsQuery.data?.items ?? []).filter(
    (item) => !pendingDeleteIds.includes(item.id),
  );
  const isTagsLoading =
    !enabled || tagsQuery.isLoading || (tagsQuery.isFetching && !tagsQuery.data);
  const selectedTag = visibleTags.find((item) => item.id === selectedTagId) ?? null;

  useEffect(() => {
    const items = visibleTags;
    if (!items.length) {
      setSelectedTagId(null);
      return;
    }

    if (!selectedTagId || !items.some((item) => item.id === selectedTagId)) {
      setSelectedTagId(items[0].id);
    }
  }, [selectedTagId, visibleTags]);

  useEffect(() => {
    if (!selectedTag) {
      return;
    }

    setEditForm({
      name: selectedTag.name,
      color: selectedTag.color ?? '',
    });
  }, [selectedTag]);

  return (
    <div className="page-grid">
      <PageHeader
        title="Tags"
        description="Central tag management for people and customer segmentation."
      />

      <div className="resource-layout">
        <Card className="resource-list">
          <div className="card-header">
            <div>
              <h2 className="card-title">Tag inventory</h2>
              <p className="card-copy">All active workspace tags.</p>
            </div>
          </div>

          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              createMutation.mutate({
                name: createForm.name,
                color: createForm.color || undefined,
              });
            }}
          >
            <label className="form-row">
              <span>Name</span>
              <Input
                value={createForm.name}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, name: event.target.value }))
                }
              />
            </label>

            <label className="form-row">
              <span>Color</span>
              <Input
                value={createForm.color}
                onChange={(event) =>
                  setCreateForm((current) => ({ ...current, color: event.target.value }))
                }
              />
            </label>

            <Button type="submit" disabled={createMutation.isPending}>
              Create tag
            </Button>
            <ActionStatus status={statusMap.create} />
          </form>

          {isTagsLoading ? (
            <div className="list">
              {Array.from({ length: 5 }).map((_, index) => (
                <div key={index} className="list-item">
                  <Skeleton className="card-skeleton" />
                </div>
              ))}
            </div>
          ) : tagsQuery.isError ? (
            <EmptyState
              title="Tags could not be loaded"
              description="The tag list did not return. Retry once the workspace session is ready."
              actionLabel="Retry"
              onAction={() => void tagsQuery.refetch()}
            />
          ) : visibleTags.length ? (
            <div className="list">
              {visibleTags.map((tag) => (
                <button
                  key={tag.id}
                  className={`list-item selectable-card${tag.id === selectedTagId ? ' selected-card' : ''}${tag.id === highlightedId ? ' feedback-highlight' : ''}`}
                  onClick={() => setSelectedTagId(tag.id)}
                  type="button"
                >
                  <div>
                    <p className="list-item-title">{tag.name}</p>
                    <p className="list-item-copy">{tag.color ?? 'No color'}</p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No tags yet"
              description="Create the first tag to start organizing people and segments."
            />
          )}

          <PaginationControls
            page={tagsQuery.data?.page ?? page}
            limit={tagsQuery.data?.limit ?? DEFAULT_PAGE_SIZE}
            total={tagsQuery.data?.total ?? 0}
            totalPages={tagsQuery.data?.totalPages ?? 0}
            itemLabel="tags"
            onPageChange={setPage}
          />
        </Card>

        <Card className="resource-detail">
          {isTagsLoading ? (
            <Skeleton className="detail-skeleton-card" />
          ) : selectedTag ? (
            <form
              className="form-stack"
              onSubmit={(event) => {
                event.preventDefault();
                updateMutation.mutate({
                  id: selectedTag.id,
                  input: {
                    name: editForm.name,
                    color: editForm.color || undefined,
                  },
                });
              }}
            >
              <div className="card-header">
                <div>
                  <h2 className="card-title">Edit tag</h2>
                  <p className="card-copy">Update or archive the selected tag.</p>
                </div>
              </div>

              <label className="form-row">
                <span>Name</span>
                <Input
                  value={editForm.name}
                  onChange={(event) =>
                    setEditForm((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </label>

              <label className="form-row">
                <span>Color</span>
                <Input
                  value={editForm.color}
                  onChange={(event) =>
                    setEditForm((current) => ({ ...current, color: event.target.value }))
                  }
                />
              </label>

              <div className="inline-actions">
                <Button type="submit" disabled={updateMutation.isPending}>
                  Save changes
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => scheduleDelete(selectedTag, 'Tag')}
                  disabled={deleteMutation.isPending || pendingDeleteIds.includes(selectedTag.id)}
                >
                  {pendingDeleteIds.includes(selectedTag.id) ? 'Undo available...' : 'Archive tag'}
                </Button>
              </div>
              <ActionStatus status={statusMap.edit} />
            </form>
          ) : (
            <EmptyState
              title="Select a tag"
              description="Choose a tag from the inventory to inspect or edit it."
            />
          )}
        </Card>
      </div>
    </div>
  );
}
