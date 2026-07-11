export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  title: string | null;
  department: string | null;
  status: string;
  firstLoginRequired: boolean;
  activeCompanyId: string | null;
  profileCompletedAt: string | null;
  lastLoginAt: string | null;
  lastActiveAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type CompanySummary = {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  industry: string | null;
};

export type MembershipSummary = {
  id: string;
  role: string;
  company: CompanySummary;
};

export type RoleSummary = {
  id: string;
  name: string;
  companyId: string;
  scopePolicy?: Record<string, unknown> | null;
};

export type OnboardingState = {
  requiresCompanySetup: boolean;
  requiresPasswordChange: boolean;
  requiresProfileCompletion: boolean;
};

export type AuthSession = {
  accessToken: string;
  user: AuthUser;
  company: CompanySummary | null;
  memberships: MembershipSummary[];
  roles: RoleSummary[];
  onboarding: OnboardingState;
};

export type AuthPayload = {
  accessToken: string;
  user: AuthUser;
  company: CompanySummary | null;
  memberships?: MembershipSummary[];
  roles?: RoleSummary[];
  onboarding: OnboardingState;
};
