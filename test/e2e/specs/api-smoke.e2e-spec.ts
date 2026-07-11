import request, { type Response, type Test } from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { E2EContext, setupE2E, teardownE2E } from '../helpers/e2e-context';
import { login } from '../helpers/auth';

type AuthPayload = {
  accessToken: string;
  user: {
    id: string;
    email: string;
    activeCompanyId: string | null;
  };
  company: {
    id: string;
    name: string;
    slug: string;
  } | null;
  memberships?: Array<{
    id: string;
    role: string;
    company: {
      id: string;
      slug: string;
      name: string;
    };
  }>;
  onboarding?: {
    requiresCompanySetup: boolean;
    requiresPasswordChange: boolean;
    requiresProfileCompletion: boolean;
  };
};

type BootstrapPayload = {
  roles: Array<{
    id: string;
    name: string;
    isDefault: boolean;
  }>;
};

type SharedState = {
  registeredEmail: string;
  resetPassword: string;
  changedPassword: string;
  registeredCompanyId: string;
  registeredAccessToken: string;
  switchedAccessToken: string;
  createdRoleId: string;
  createdUserId: string;
  customerId: string;
  customerContactId: string;
  tagId: string;
  personId: string;
  dealId: string;
  taskId: string;
  noteId: string;
  templateId: string;
  communicationId: string;
  workflowRuleId: string;
  segmentId: string;
  campaignId: string;
  cancelCampaignId: string;
};

function unwrap<T>(response: Response): T {
  return (response.body?.data ?? response.body) as T;
}

function withAuth(test: Test, token: string, companyId?: string) {
  test.set('Authorization', `Bearer ${token}`);
  if (companyId) {
    test.set('x-company-id', companyId);
  }

  return test;
}

async function loginPayload(
  app: INestApplication,
  email: string,
  password: string,
): Promise<AuthPayload> {
  const response = await request(app.getHttpServer())
    .post('/auth/login')
    .send({ email, password })
    .expect(201);

  return unwrap<AuthPayload>(response);
}

describe('API Smoke Coverage (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let seed: E2EContext['seed'];
  let acmeAdminToken: string;
  let acmeManagerToken: string;
  let acmeRepresentativeToken: string;
  const state = {} as SharedState;

  beforeAll(async () => {
    const ctx = await setupE2E();
    app = ctx.app;
    prisma = ctx.prisma;
    seed = ctx.seed;
    acmeAdminToken = await login(
      app,
      seed.users.acmeAdmin.email,
      seed.passwordPlain,
      seed.companies.acme.slug,
    );
    acmeManagerToken = await login(
      app,
      seed.users.acmeManager.email,
      seed.passwordPlain,
      seed.companies.acme.slug,
    );
    acmeRepresentativeToken = await login(
      app,
      seed.users.acmeMember.email,
      seed.passwordPlain,
      seed.companies.acme.slug,
    );
  });

  afterAll(async () => {
    await teardownE2E(app);
  });

  it('covers root, health, auth, and onboarding endpoints', async () => {
    const rootResponse = await request(app.getHttpServer()).get('/').expect(200);
    expect(unwrap<string>(rootResponse)).toContain('Hello');

    const healthResponse = await request(app.getHttpServer())
      .get('/health')
      .expect(200);
    expect(unwrap<{ status: string }>(healthResponse).status).toBe('ok');

    const healthMeResponse = await withAuth(
      request(app.getHttpServer()).get('/health/me'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(
      unwrap<{ resolvedCompanyId: string }>(healthMeResponse).resolvedCompanyId,
    ).toBe(seed.companies.acme.id);

    const healthEchoResponse = await withAuth(
      request(app.getHttpServer()).post('/health/echo'),
      acmeAdminToken,
    )
      .send({ name: 'smoke-echo' })
      .expect(201);
    expect(unwrap<{ name: string }>(healthEchoResponse).name).toBe(
      'smoke-echo',
    );

    const auditProbeResponse = await withAuth(
      request(app.getHttpServer()).get('/health/audit-probe'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(unwrap<{ ok: boolean }>(auditProbeResponse).ok).toBe(true);

    const authMeResponse = await withAuth(
      request(app.getHttpServer()).get('/auth/me'),
      acmeAdminToken,
    ).expect(200);
    expect(unwrap<{ user: { email: string } }>(authMeResponse).user.email).toBe(
      seed.users.acmeAdmin.email,
    );

    const updateProfileResponse = await withAuth(
      request(app.getHttpServer()).patch('/auth/me/profile'),
      acmeAdminToken,
    )
      .send({
        firstName: 'Acme',
        lastName: 'Admin',
        phone: '+1-555-100-9999',
        title: 'Smoke Owner',
        department: 'Operations',
      })
      .expect(200);
    expect(unwrap<{ title: string }>(updateProfileResponse).title).toBe(
      'Smoke Owner',
    );

    state.registeredEmail = 'smoke.registered@example.com';
    state.resetPassword = 'ResetPass123!';
    state.changedPassword = 'ChangedPass123!';

    const registerResponse = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        firstName: 'Smoke',
        lastName: 'Owner',
        email: state.registeredEmail,
        password: seed.passwordPlain,
      })
      .expect(201);
    const registerPayload = unwrap<AuthPayload>(registerResponse);
    expect(registerPayload.onboarding?.requiresCompanySetup).toBe(true);

    const forgotPasswordResponse = await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: state.registeredEmail })
      .expect(201);
    const forgotPasswordPayload = unwrap<{
      sent: boolean;
      debugResetToken?: string;
    }>(forgotPasswordResponse);
    expect(forgotPasswordPayload.sent).toBe(true);
    expect(forgotPasswordPayload.debugResetToken).toBeTruthy();

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({
        token: forgotPasswordPayload.debugResetToken,
        password: state.resetPassword,
      })
      .expect(201);

    const registeredSession = await loginPayload(
      app,
      state.registeredEmail,
      state.resetPassword,
    );
    expect(registeredSession.company).toBeNull();

    const onboardingResponse = await withAuth(
      request(app.getHttpServer()).post('/onboarding/company'),
      registerPayload.accessToken,
    )
      .send({
        name: 'Smoke Workspace',
        phone: '+1-555-333-0000',
        industry: 'Consulting',
      })
      .expect(201);
    const onboardingPayload = unwrap<{
      accessToken: string;
      company: { id: string; slug: string };
    }>(onboardingResponse);
    state.registeredCompanyId = onboardingPayload.company.id;
    state.registeredAccessToken = onboardingPayload.accessToken;

    const bootstrapResponse = await withAuth(
      request(app.getHttpServer()).get('/onboarding/bootstrap'),
      state.registeredAccessToken,
      state.registeredCompanyId,
    ).expect(200);
    const bootstrapPayload = unwrap<BootstrapPayload>(bootstrapResponse);
    expect(bootstrapPayload.roles.length).toBeGreaterThan(0);

    const representativeRoleId =
      bootstrapPayload.roles.find((role) => role.name === 'Representative')?.id ??
      bootstrapPayload.roles[0].id;

    const teamSetupResponse = await withAuth(
      request(app.getHttpServer()).post('/onboarding/team-setup'),
      state.registeredAccessToken,
      state.registeredCompanyId,
    )
      .send({
        users: [
          {
            firstName: 'Team',
            lastName: 'Member',
            email: 'team.member@example.com',
            roleIds: [representativeRoleId],
            tempPassword: 'TeamPass123!',
          },
        ],
      })
      .expect(201);
    expect(
      unwrap<{ summary: { created: number } }>(teamSetupResponse).summary.created,
    ).toBe(1);

    await withAuth(
      request(app.getHttpServer()).post('/auth/change-password'),
      registeredSession.accessToken,
    )
      .send({
        currentPassword: state.resetPassword,
        newPassword: state.changedPassword,
      })
      .expect(201);

    const changedPasswordSession = await loginPayload(
      app,
      state.registeredEmail,
      state.changedPassword,
    );
    state.registeredAccessToken = changedPasswordSession.accessToken;
    expect(changedPasswordSession.user.email).toBe(state.registeredEmail);
  });

  it('covers system-admin, settings, role, user, and switch-company endpoints', async () => {
    const settingsResponse = await withAuth(
      request(app.getHttpServer()).get('/settings/workspace'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(
      unwrap<{ company: { id: string } }>(settingsResponse).company.id,
    ).toBe(seed.companies.acme.id);

    const updateSettingsResponse = await withAuth(
      request(app.getHttpServer()).patch('/settings/workspace'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        name: 'Acme Inc Smoke',
        phone: '+1-555-100-7777',
        industry: 'SaaS',
      })
      .expect(200);
    expect(unwrap<{ name: string }>(updateSettingsResponse).name).toBe(
      'Acme Inc Smoke',
    );

    const permissionsCatalogResponse = await withAuth(
      request(app.getHttpServer()).get('/system-admin/roles/permissions/catalog'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    const permissionsCatalog = unwrap<{
      items: string[];
      defaultScopePolicy: Record<string, unknown>;
    }>(permissionsCatalogResponse);
    expect(permissionsCatalog.items).toContain('user:create');

    const rolesListResponse = await withAuth(
      request(app.getHttpServer()).get('/system-admin/roles?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(
      unwrap<{ items: Array<{ id: string }> }>(rolesListResponse).items.length,
    ).toBeGreaterThan(0);

    const createRoleResponse = await withAuth(
      request(app.getHttpServer()).post('/system-admin/roles'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        name: 'Smoke Analyst',
        description: 'Smoke-only role',
        permissionKeys: ['user:read', 'customer:read', 'dashboard:read'],
        scopePolicy: permissionsCatalog.defaultScopePolicy,
      })
      .expect(201);
    state.createdRoleId = unwrap<{ id: string }>(createRoleResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/system-admin/roles/${state.createdRoleId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/system-admin/roles/${state.createdRoleId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        description: 'Updated smoke-only role',
        permissionKeys: ['user:read', 'customer:read', 'dashboard:read', 'task:read'],
      })
      .expect(200);

    const duplicateRoleResponse = await withAuth(
      request(app.getHttpServer()).post(`/system-admin/roles/${state.createdRoleId}/duplicate`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ name: 'Smoke Analyst Copy' })
      .expect(201);
    const duplicateRoleId = unwrap<{ id: string }>(duplicateRoleResponse).id;

    await withAuth(
      request(app.getHttpServer()).delete(`/system-admin/roles/${duplicateRoleId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const adminUsersListResponse = await withAuth(
      request(app.getHttpServer()).get('/system-admin/users?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(
      unwrap<{ items: Array<{ id: string }> }>(adminUsersListResponse).items.length,
    ).toBeGreaterThan(0);

    const createUserResponse = await withAuth(
      request(app.getHttpServer()).post('/system-admin/users'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        firstName: 'Smoke',
        lastName: 'Operator',
        email: 'smoke.operator@acme.com',
        roleIds: [state.createdRoleId],
        tempPassword: 'TempPass123!',
        phone: '+1-555-888-0000',
      })
      .expect(201);
    state.createdUserId = unwrap<{ id: string }>(createUserResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/system-admin/users/${state.createdUserId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/system-admin/users/${state.createdUserId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        department: 'Support',
        title: 'Support Specialist',
        roleIds: [state.createdRoleId],
      })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).post(`/system-admin/users/${state.createdUserId}/status`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ status: 'disabled' })
      .expect(201);

    await withAuth(
      request(app.getHttpServer()).post('/system-admin/users'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        firstName: 'Smoke',
        lastName: 'Owner',
        email: state.registeredEmail,
        roleIds: [seed.roles.acmeRoles.Representative],
        tempPassword: state.changedPassword,
      })
      .expect(201);

    const switchCompanyResponse = await withAuth(
      request(app.getHttpServer()).post('/auth/switch-company'),
      state.registeredAccessToken,
    )
      .send({ companyId: seed.companies.acme.id })
      .expect(201);
    state.switchedAccessToken = unwrap<{ accessToken: string }>(
      switchCompanyResponse,
    ).accessToken;

    const switchedMeResponse = await withAuth(
      request(app.getHttpServer()).get('/auth/me'),
      state.switchedAccessToken,
    ).expect(200);
    expect(
      unwrap<{ company: { id: string } | null }>(switchedMeResponse).company?.id,
    ).toBe(seed.companies.acme.id);

    const auditLogsResponse = await withAuth(
      request(app.getHttpServer()).get('/system-admin/audit-logs?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(
      unwrap<{ items: Array<{ id: string }> }>(auditLogsResponse).items.length,
    ).toBeGreaterThan(0);
  });

  it('covers customers, contacts, people, deals, tasks, notes, tags, search, and dashboard endpoints', async () => {
    const dashboardAdmin = await withAuth(
      request(app.getHttpServer()).get('/dashboard/summary'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(unwrap<{ variant: string }>(dashboardAdmin).variant).toBe('super_admin');

    const dashboardManager = await withAuth(
      request(app.getHttpServer()).get('/dashboard/summary'),
      acmeManagerToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(unwrap<{ variant: string }>(dashboardManager).variant).toBe('manager');

    const dashboardRepresentative = await withAuth(
      request(app.getHttpServer()).get('/dashboard/summary'),
      acmeRepresentativeToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(unwrap<{ variant: string }>(dashboardRepresentative).variant).toBe(
      'representative',
    );

    const tagsListResponse = await withAuth(
      request(app.getHttpServer()).get('/tags?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
    expect(unwrap<{ items: unknown[] }>(tagsListResponse).items.length).toBeGreaterThan(0);

    const createTagResponse = await withAuth(
      request(app.getHttpServer()).post('/tags'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ name: 'Smoke Tag', color: '#123456' })
      .expect(201);
    state.tagId = unwrap<{ id: string }>(createTagResponse).id;

    await withAuth(
      request(app.getHttpServer()).patch(`/tags/${state.tagId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ color: '#654321' })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).get('/customers?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createCustomerResponse = await withAuth(
      request(app.getHttpServer()).post('/customers'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        name: 'Smoke Customer Co',
        email: 'smoke.customer@example.com',
        phone: '+1-555-222-0000',
      })
      .expect(201);
    state.customerId = unwrap<{ id: string }>(createCustomerResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/customers/${state.customerId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/customers/${state.customerId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ phone: '+1-555-222-9999' })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).get(`/customers/${state.customerId}/contacts?limit=20`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createContactResponse = await withAuth(
      request(app.getHttpServer()).post(`/customers/${state.customerId}/contacts`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        firstName: 'Smoke',
        lastName: 'Buyer',
        email: 'smoke.buyer@example.com',
        phone: '+1-555-222-1111',
        title: 'Buyer',
        isPrimary: true,
      })
      .expect(201);
    state.customerContactId = unwrap<{ id: string }>(createContactResponse).id;

    await withAuth(
      request(app.getHttpServer()).patch(
        `/customers/${state.customerId}/contacts/${state.customerContactId}`,
      ),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ title: 'Procurement Lead' })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).get('/people?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createPersonResponse = await withAuth(
      request(app.getHttpServer()).post('/people'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        firstName: 'Smoke',
        lastName: 'Person',
        email: 'smoke.person@example.com',
        phone: '+1-555-333-0001',
        source: 'website',
        tagIds: [state.tagId],
        initialNote: 'Initial smoke note',
      })
      .expect(201);
    state.personId = unwrap<{ id: string }>(createPersonResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/people/${state.personId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/people/${state.personId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        source: 'referral',
        tagIds: [state.tagId],
      })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).get('/deals?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createDealResponse = await withAuth(
      request(app.getHttpServer()).post('/deals'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        customerId: state.customerId,
        title: 'Smoke Expansion Deal',
        value: 25000,
        currency: 'USD',
      })
      .expect(201);
    state.dealId = unwrap<{ id: string }>(createDealResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/deals/${state.dealId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/deals/${state.dealId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ value: 27500 })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/deals/${state.dealId}/stage`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ stage: 'qualified' })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).get('/tasks?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createTaskResponse = await withAuth(
      request(app.getHttpServer()).post('/tasks'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        title: 'Smoke Follow Up',
        assigneeId: seed.users.acmeMember.id,
        customerId: state.customerId,
        dealId: state.dealId,
        dueDate: new Date(Date.now() + 86400000).toISOString(),
      })
      .expect(201);
    state.taskId = unwrap<{ id: string }>(createTaskResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/tasks/${state.taskId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/tasks/${state.taskId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ description: 'Updated smoke task' })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/tasks/${state.taskId}/status`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ status: 'in_progress' })
      .expect(200);

    const createNoteResponse = await withAuth(
      request(app.getHttpServer()).post('/notes'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        entityType: 'customer',
        entityId: state.customerId,
        title: 'Smoke note',
        content: 'Customer note from smoke test',
      })
      .expect(201);
    state.noteId = unwrap<{ id: string }>(createNoteResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(
        `/notes?entityType=customer&entityId=${state.customerId}&limit=20`,
      ),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).get('/search?q=Seed&types=customers,deals,contacts'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/tasks/${state.taskId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/deals/${state.dealId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/people/${state.personId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(
        `/customers/${state.customerId}/contacts/${state.customerContactId}`,
      ),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/customers/${state.customerId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/tags/${state.tagId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
  });

  it('covers templates, communications, workflows, segments, campaigns, and reports endpoints', async () => {
    await withAuth(
      request(app.getHttpServer()).get('/templates'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createTemplateResponse = await withAuth(
      request(app.getHttpServer()).post('/templates'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        channel: 'email',
        name: 'Smoke Template',
        key: 'smoke-template',
        subject: 'Smoke Subject',
        body: 'Hello {{name}}',
      })
      .expect(201);
    state.templateId = unwrap<{ id: string }>(createTemplateResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/templates/${state.templateId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/templates/${state.templateId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ subject: 'Smoke Subject Updated' })
      .expect(200);

    const sendCommunicationResponse = await withAuth(
      request(app.getHttpServer()).post('/communications/send'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        channel: 'email',
        to: 'seed.person.001@example.com',
        customerId: seed.datasets.acme.people[0].id,
        subject: 'Smoke message',
        body: 'This is a smoke communication',
      })
      .expect(201);
    state.communicationId = unwrap<{ id: string }>(sendCommunicationResponse).id;

    await withAuth(
      request(app.getHttpServer()).get('/communications'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).get('/workflow-rules'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createWorkflowRuleResponse = await withAuth(
      request(app.getHttpServer()).post('/workflow-rules'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        name: 'Smoke Workflow',
        eventKey: 'customer_created',
        enabled: true,
        conditions: { source: 'website' },
        action: {
          type: 'sendMessage',
          channel: 'email',
          to: { source: 'customer.email' },
          body: 'Welcome {{name}}',
        },
      })
      .expect(201);
    state.workflowRuleId = unwrap<{ id: string }>(createWorkflowRuleResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/workflow-rules/${state.workflowRuleId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/workflow-rules/${state.workflowRuleId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ enabled: false })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).get(
        `/workflow-rules/${String(seed.entities.workflowRule.id)}/runs`,
      ),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).get(
        `/workflow-rules/runs/${String(seed.entities.workflowRun.id)}`,
      ),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).get('/segments?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createSegmentResponse = await withAuth(
      request(app.getHttpServer()).post('/segments'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        name: 'Smoke Segment',
        description: 'Smoke audience',
        rules: {
          conditions: [
            {
              field: 'tagId',
              operator: 'equals',
              value: String(seed.datasets.acme.tags[0].id),
            },
          ],
        },
      })
      .expect(201);
    state.segmentId = unwrap<{ id: string }>(createSegmentResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/segments/${state.segmentId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/segments/${state.segmentId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ description: 'Updated smoke audience' })
      .expect(200);

    await withAuth(
      request(app.getHttpServer()).get('/campaigns?limit=20'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    const createCampaignResponse = await withAuth(
      request(app.getHttpServer()).post('/campaigns'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        name: 'Smoke Campaign',
        channel: 'email',
        audienceType: 'manual',
        customerIds: [String(seed.datasets.acme.people[0].id)],
        templateId: state.templateId,
        subject: 'Smoke Campaign Subject',
        body: 'Smoke campaign body',
      })
      .expect(201);
    state.campaignId = unwrap<{ id: string }>(createCampaignResponse).id;

    await withAuth(
      request(app.getHttpServer()).get(`/campaigns/${state.campaignId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).patch(`/campaigns/${state.campaignId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({ body: 'Updated smoke campaign body' })
      .expect(200);

    const createCancelableCampaignResponse = await withAuth(
      request(app.getHttpServer()).post('/campaigns'),
      acmeAdminToken,
      seed.companies.acme.id,
    )
      .send({
        name: 'Smoke Campaign Cancelable',
        channel: 'email',
        audienceType: 'manual',
        customerIds: [String(seed.datasets.acme.people[1].id)],
        templateId: state.templateId,
        subject: 'Smoke Campaign Cancel Subject',
        body: 'Smoke campaign cancel body',
      })
      .expect(201);
    state.cancelCampaignId = unwrap<{ id: string }>(
      createCancelableCampaignResponse,
    ).id;

    await withAuth(
      request(app.getHttpServer()).post(`/campaigns/${state.cancelCampaignId}/cancel`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(201);

    await withAuth(
      request(app.getHttpServer()).post(`/campaigns/${state.campaignId}/launch`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(201);

    await withAuth(
      request(app.getHttpServer()).get('/reports/overview'),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/campaigns/${state.cancelCampaignId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/campaigns/${state.campaignId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/segments/${state.segmentId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/workflow-rules/${state.workflowRuleId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);

    await withAuth(
      request(app.getHttpServer()).delete(`/templates/${state.templateId}`),
      acmeAdminToken,
      seed.companies.acme.id,
    ).expect(200);
  });
});
