import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EmptyState } from '@/components/app/empty-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/app/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import {
  getWorkspaceSettings,
  updateWorkspaceSettings,
} from '@/features/settings/api/settings-api';
import { useWorkspaceQueryScope } from '@/lib/auth/use-workspace-query-scope';
import { getApiErrorMessage } from '@/lib/errors/api-error';
import { formatDate } from '@/lib/format/formatters';

const emptyForm = {
  name: '',
  phone: '',
  industry: '',
};

export function SettingsPage() {
  const queryClient = useQueryClient();
  const { queryScope, enabled } = useWorkspaceQueryScope();
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const settingsQuery = useQuery({
    queryKey: ['workspace-settings', queryScope],
    queryFn: getWorkspaceSettings,
    enabled,
  });

  useEffect(() => {
    if (!settingsQuery.data) {
      return;
    }

    setForm({
      name: settingsQuery.data.company.name,
      phone: settingsQuery.data.company.phone ?? '',
      industry: settingsQuery.data.company.industry ?? '',
    });
  }, [settingsQuery.data]);

  const updateMutation = useMutation({
    mutationFn: () =>
      updateWorkspaceSettings({
        name: form.name,
        phone: form.phone,
        industry: form.industry,
      }),
    onSuccess: async () => {
      setMessage('Workspace settings updated successfully.');
      await queryClient.invalidateQueries({ queryKey: ['workspace-settings'] });
    },
    onError: (error) =>
      setMessage(getApiErrorMessage(error, 'Workspace update failed.')),
  });

  const isSettingsLoading =
    !enabled || settingsQuery.isLoading || (settingsQuery.isFetching && !settingsQuery.data);
  const settings = settingsQuery.data;

  return (
    <div className="page-grid">
      <PageHeader
        title="Settings"
        description="Manage workspace profile information and delivery environment state."
      />

      {message ? <div className="helper-text">{message}</div> : null}

      {isSettingsLoading ? (
        <div className="module-grid">
          <Card className="table-card">
            <Skeleton className="detail-skeleton-card" />
          </Card>
          <Card className="table-card">
            <Skeleton className="detail-skeleton-card" />
          </Card>
        </div>
      ) : settingsQuery.isError || !settings ? (
        <Card className="table-card">
          <EmptyState
            title="Workspace settings could not be loaded"
            description="The active workspace profile did not return. Retry once the session context is ready."
            actionLabel="Retry"
            onAction={() => void settingsQuery.refetch()}
          />
        </Card>
      ) : (
        <div className="module-grid">
          <Card className="table-card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Workspace profile</h2>
                <p className="card-copy">Update the company information used across the CRM.</p>
              </div>
            </div>

            <form
              className="form-stack"
              onSubmit={(event) => {
                event.preventDefault();
                updateMutation.mutate();
              }}
            >
              <label className="form-row">
                <span>Name</span>
                <Input
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, name: event.target.value }))
                  }
                />
              </label>

              <div className="form-grid">
                <label className="form-row">
                  <span>Phone</span>
                  <Input
                    value={form.phone}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, phone: event.target.value }))
                    }
                  />
                </label>

                <label className="form-row">
                  <span>Industry</span>
                  <Input
                    value={form.industry}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        industry: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>

              <Button type="submit" disabled={updateMutation.isPending}>
                Save workspace
              </Button>
            </form>
          </Card>

          <Card className="table-card">
            <div className="card-header">
              <div>
                <h2 className="card-title">Workspace summary</h2>
                <p className="card-copy">Current tenant metadata and communication mode.</p>
              </div>
            </div>

            <div className="info-list">
              <div className="info-row">
                <span>Slug</span>
                <strong>{settings.company.slug}</strong>
              </div>
              <div className="info-row">
                <span>Created</span>
                <strong>{formatDate(settings.company.createdAt)}</strong>
              </div>
              <div className="info-row">
                <span>Members</span>
                <strong>{settings.metrics.membersCount}</strong>
              </div>
              <div className="info-row">
                <span>Templates</span>
                <strong>{settings.metrics.templatesCount}</strong>
              </div>
              <div className="info-row">
                <span>Campaigns</span>
                <strong>{settings.metrics.campaignsCount}</strong>
              </div>
              <div className="info-row">
                <span>Communications mode</span>
                <strong>{settings.communications.mode}</strong>
              </div>
              <div className="info-row">
                <span>Fallback enabled</span>
                <strong>
                  {settings.communications.allowFakeFallback ? 'Yes' : 'No'}
                </strong>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
