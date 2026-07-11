import { http, unwrapResponse } from '@/lib/api/http';

export type WorkspaceSettings = {
  company: {
    id: string;
    name: string;
    slug: string;
    phone: string | null;
    industry: string | null;
    createdAt: string;
    onboardingCompletedAt: string | null;
    isActive: boolean;
  };
  metrics: {
    membersCount: number;
    templatesCount: number;
    campaignsCount: number;
  };
  communications: {
    mode: string;
    allowFakeFallback: boolean;
  };
};

export async function getWorkspaceSettings() {
  const response = await http.get('/settings/workspace');
  return unwrapResponse<WorkspaceSettings>(response.data);
}

export async function updateWorkspaceSettings(input: {
  name?: string;
  phone?: string;
  industry?: string;
}) {
  const response = await http.patch('/settings/workspace', input);
  return unwrapResponse<WorkspaceSettings['company']>(response.data);
}
