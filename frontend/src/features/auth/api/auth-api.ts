import { http, unwrapResponse } from '@/lib/api/http';
import type {
  AuthPayload,
  AuthSession,
  CompanySummary,
  MembershipSummary,
  OnboardingState,
  RoleSummary,
} from '@/lib/auth/types';

type LoginInput = {
  email: string;
  password: string;
};

type RegisterInput = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
};

type ForgotPasswordInput = {
  email: string;
};

type ResetPasswordInput = {
  token: string;
  password: string;
};

type UpdateProfileInput = {
  firstName?: string;
  lastName?: string;
  phone?: string;
  title?: string;
  department?: string;
};

type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
};

type SwitchCompanyInput = {
  companyId: string;
};

type MePayload = {
  user: AuthSession['user'];
  company: CompanySummary | null;
  memberships: MembershipSummary[];
  roles: RoleSummary[];
  onboarding: OnboardingState;
};

function normalizeAuthPayload(payload: AuthPayload): AuthSession {
  return {
    accessToken: payload.accessToken,
    user: payload.user,
    company: payload.company,
    memberships: payload.memberships ?? [],
    roles: payload.roles ?? [],
    onboarding: payload.onboarding,
  };
}

export async function login(input: LoginInput) {
  const response = await http.post('/auth/login', input);
  return normalizeAuthPayload(unwrapResponse<AuthPayload>(response.data));
}

export async function register(input: RegisterInput) {
  const response = await http.post('/auth/register', input);
  return normalizeAuthPayload(unwrapResponse<AuthPayload>(response.data));
}

export async function forgotPassword(input: ForgotPasswordInput) {
  const response = await http.post('/auth/forgot-password', input);
  return unwrapResponse<{ sent: boolean; message: string; debugResetToken?: string }>(
    response.data,
  );
}

export async function resetPassword(input: ResetPasswordInput) {
  const response = await http.post('/auth/reset-password', input);
  return unwrapResponse<{ passwordUpdated: boolean }>(response.data);
}

export async function getMe(accessToken?: string) {
  const response = await http.get('/auth/me', {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
  });
  return unwrapResponse<MePayload>(response.data);
}

export async function updateProfile(input: UpdateProfileInput) {
  const response = await http.patch('/auth/me/profile', input);
  return unwrapResponse<AuthSession['user']>(response.data);
}

export async function changePassword(input: ChangePasswordInput) {
  const response = await http.post('/auth/change-password', input);
  return unwrapResponse<{ passwordUpdated: boolean }>(response.data);
}

export async function switchCompany(input: SwitchCompanyInput) {
  const response = await http.post('/auth/switch-company', input);
  return unwrapResponse<{ accessToken: string; company: CompanySummary }>(response.data);
}
