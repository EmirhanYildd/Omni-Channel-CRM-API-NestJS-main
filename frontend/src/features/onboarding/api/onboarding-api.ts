import { http, unwrapResponse } from '@/lib/api/http';
import type { CompanySummary } from '@/lib/auth/types';

export type CreateCompanyInput = {
  name: string;
  phone?: string;
  industry?: string;
};

export type TeamSetupUserInput = {
  firstName: string;
  lastName: string;
  email: string;
  roleIds: string[];
  tempPassword?: string;
  firstLoginRequired?: boolean;
  status?: 'active' | 'disabled';
};

export async function createCompany(input: CreateCompanyInput) {
  const response = await http.post('/onboarding/company', input);
  return unwrapResponse<{
    accessToken: string;
    company: CompanySummary;
    defaultRoles: Record<string, string>;
  }>(response.data);
}

export async function getOnboardingBootstrap() {
  const response = await http.get('/onboarding/bootstrap');
  return unwrapResponse<{
    roles: Array<{
      id: string;
      name: string;
      description: string | null;
      isSystem: boolean;
      isDefault: boolean;
      scopePolicy: Record<string, unknown> | null;
    }>;
  }>(response.data);
}

export async function submitTeamSetup(input: { users: TeamSetupUserInput[] }) {
  const response = await http.post('/onboarding/team-setup', input);
  return unwrapResponse<{
    summary: {
      requested: number;
      created: number;
      failed: number;
    };
    created: Array<Record<string, unknown>>;
    failed: Array<Record<string, unknown>>;
  }>(response.data);
}
