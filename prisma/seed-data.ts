import { CustomerSource, PrismaClient, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { RbacProvisioningService } from '../src/common/rbac/rbac-provisioning.service';
import { hashToken } from '../src/common/security/token.util';

type SeedMode = 'full' | 'e2e';

type SeedOptions = {
  mode?: SeedMode;
  companyCount?: number;
  richRecordCount?: number;
  passwordPlain?: string;
};

type SeedConfig = {
  mode: SeedMode;
  companyCount: number;
  richRecordCount: number;
  passwordPlain: string;
};

type CompanySummary = {
  id: string;
  name: string;
  slug: string;
};

type UserSummary = {
  id: string;
  email: string;
  fullName: string;
  activeCompanyId: string | null;
};

type SeedEntity = {
  id: string;
  [key: string]: unknown;
};

type RichDataset = {
  accounts: SeedEntity[];
  people: SeedEntity[];
  contacts: SeedEntity[];
  deals: SeedEntity[];
  tasks: SeedEntity[];
  notes: SeedEntity[];
  tags: SeedEntity[];
  templates: SeedEntity[];
  workflowRules: SeedEntity[];
  workflowRuns: SeedEntity[];
  segments: SeedEntity[];
  campaigns: SeedEntity[];
  communicationRecords: SeedEntity[];
  auditLogs: SeedEntity[];
};

const DEFAULT_PASSWORD = 'Pass123!';
const DEFAULT_FULL_CONFIG: SeedConfig = {
  mode: 'full',
  companyCount: 100,
  richRecordCount: 100,
  passwordPlain: DEFAULT_PASSWORD,
};
const DEFAULT_E2E_CONFIG: SeedConfig = {
  mode: 'e2e',
  companyCount: 2,
  richRecordCount: 12,
  passwordPlain: DEFAULT_PASSWORD,
};

const SEED_ACCOUNT_PREFIX = 'Seed Account ';
const SEED_PERSON_PREFIX = 'Seed Person ';
const SEED_TAG_PREFIX = 'Seed Tag ';
const SEED_DEAL_PREFIX = 'Seed Deal ';
const SEED_TASK_PREFIX = 'Seed Task ';
const SEED_NOTE_PREFIX = 'Seed Note ';
const SEED_TEMPLATE_PREFIX = 'seed-template-';
const SEED_WORKFLOW_PREFIX = 'Seed Workflow ';
const SEED_SEGMENT_PREFIX = 'Seed Segment ';
const SEED_CAMPAIGN_PREFIX = 'Seed Campaign ';
const SEED_AUDIT_PREFIX = 'seed:';
const SEED_OWNER_EMAIL_DOMAIN = '@seed.demo';
const SEED_DATA_EMAIL_DOMAIN = '@seed.acme.demo';

const TAG_COLORS = [
  '#0F766E',
  '#B45309',
  '#BE123C',
  '#1D4ED8',
  '#6D28D9',
  '#047857',
  '#C2410C',
  '#7C2D12',
  '#334155',
  '#0369A1',
];

const CUSTOMER_SOURCES: CustomerSource[] = [
  CustomerSource.website,
  CustomerSource.referral,
  CustomerSource.linkedin,
  CustomerSource.conference,
  CustomerSource.outbound,
];

const DEAL_STAGES = [
  'new',
  'contacted',
  'qualified',
  'proposal_sent',
  'negotiation',
  'won',
  'lost',
] as const;

const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
const TASK_STATUSES = ['todo', 'in_progress', 'done', 'canceled'] as const;
const NOTE_TYPES = ['note', 'call', 'meeting', 'comment'] as const;
const NOTE_ENTITY_TYPES = ['customer', 'deal', 'task'] as const;
const CHANNELS = ['email', 'sms', 'push'] as const;
const COMMUNICATION_STATUSES = ['queued', 'sent', 'delivered', 'failed'] as const;
const TRIGGER_SOURCES = ['manual', 'workflow', 'campaign'] as const;
const WORKFLOW_EVENT_KEYS = [
  'customer_created',
  'deal_stage_changed',
  'task_overdue',
] as const;
const WORKFLOW_RUN_STATUSES = ['success', 'failed', 'skipped'] as const;
const CAMPAIGN_STATUSES = [
  'draft',
  'scheduled',
  'sending',
  'done',
  'canceled',
  'failed',
] as const;
const CAMPAIGN_AUDIENCE_TYPES = ['segment', 'manual'] as const;
const INDUSTRIES = [
  'SaaS',
  'Retail',
  'Healthcare',
  'Finance',
  'Manufacturing',
  'Logistics',
  'Education',
  'Media',
];

const rbacProvisioning = new RbacProvisioningService();

export async function seedBase(
  prisma: PrismaClient,
  options: SeedOptions = {},
) {
  const config = resolveConfig(options);
  const passwordHash = await bcrypt.hash(config.passwordPlain, 10);

  await rbacProvisioning.ensurePermissionCatalog(prisma);

  const acme = await upsertCompany(prisma, {
    name: 'Acme Inc',
    slug: 'acme',
    phone: '+1-555-100-1000',
    industry: 'SaaS',
  });
  const beta = await upsertCompany(prisma, {
    name: 'Beta LLC',
    slug: 'beta',
    phone: '+1-555-200-2000',
    industry: 'Retail',
  });

  const acmeAdmin = await upsertUser(prisma, {
    email: 'admin@acme.com',
    firstName: 'Acme',
    lastName: 'Admin',
    passwordHash,
    activeCompanyId: acme.id,
    status: UserStatus.active,
    profileCompletedAt: new Date(),
    lastLoginAt: new Date(),
    lastActiveAt: new Date(),
  });
  const acmeManager = await upsertUser(prisma, {
    email: 'manager@acme.com',
    firstName: 'Acme',
    lastName: 'Manager',
    passwordHash,
    activeCompanyId: acme.id,
    status: UserStatus.active,
    profileCompletedAt: new Date(),
    lastLoginAt: new Date(),
    lastActiveAt: new Date(),
  });
  const acmeMember = await upsertUser(prisma, {
    email: 'member@acme.com',
    firstName: 'Acme',
    lastName: 'Member',
    passwordHash,
    activeCompanyId: acme.id,
    status: UserStatus.active,
    firstLoginRequired: true,
  });
  const betaAdmin = await upsertUser(prisma, {
    email: 'admin@beta.com',
    firstName: 'Beta',
    lastName: 'Admin',
    passwordHash,
    activeCompanyId: beta.id,
    status: UserStatus.active,
    profileCompletedAt: new Date(),
    lastLoginAt: new Date(),
    lastActiveAt: new Date(),
  });

  await ensureMembership(prisma, acmeAdmin.id, acme.id, 'owner');
  await ensureMembership(prisma, acmeManager.id, acme.id, 'admin');
  await ensureMembership(prisma, acmeMember.id, acme.id, 'member');
  await ensureMembership(prisma, betaAdmin.id, beta.id, 'owner');

  const acmeRoles = await rbacProvisioning.provisionCompanyDefaults(
    prisma,
    acme.id,
    acmeAdmin.id,
  );
  const betaRoles = await rbacProvisioning.provisionCompanyDefaults(
    prisma,
    beta.id,
    betaAdmin.id,
  );

  await ensureUserRole(prisma, acmeManager.id, acmeRoles.Manager);
  await ensureUserRole(prisma, acmeMember.id, acmeRoles.Representative);

  const genericCompanies = await seedGenericWorkspaces(prisma, {
    totalCompanies: config.companyCount,
    passwordHash,
  });

  const acmeDataset = await seedRichAcmeData(prisma, {
    companyId: acme.id,
    richRecordCount: config.richRecordCount,
    users: [acmeAdmin, acmeManager, acmeMember],
  });

  const allSeedUsers = [acmeAdmin, acmeManager, acmeMember, betaAdmin].concat(
    genericCompanies.owners,
  );

  await seedPasswordResetTokens(prisma, allSeedUsers.slice(0, 100));

  return {
    passwordPlain: config.passwordPlain,
    companies: {
      acme,
      beta,
      extras: genericCompanies.companies,
    },
    users: {
      acmeAdmin,
      acmeManager,
      acmeMember,
      betaAdmin,
      extras: genericCompanies.owners,
    },
    roles: {
      acmeRoles,
      betaRoles,
    },
    entities: {
      customer: acmeDataset.people[0],
      account: acmeDataset.accounts[0],
      deal: acmeDataset.deals[0],
      task: acmeDataset.tasks[0],
      contact: acmeDataset.contacts[0],
      tag: acmeDataset.tags[0],
      template: acmeDataset.templates[0],
      segment: acmeDataset.segments[0],
      campaign: acmeDataset.campaigns[0],
      workflowRule: acmeDataset.workflowRules[0],
      workflowRun: acmeDataset.workflowRuns[0],
    },
    datasets: {
      acme: acmeDataset,
    },
  };
}

function resolveConfig(options: SeedOptions): SeedConfig {
  const defaults =
    options.mode === 'e2e' ? DEFAULT_E2E_CONFIG : DEFAULT_FULL_CONFIG;

  return {
    mode: options.mode ?? defaults.mode,
    companyCount: options.companyCount ?? defaults.companyCount,
    richRecordCount: options.richRecordCount ?? defaults.richRecordCount,
    passwordPlain: options.passwordPlain ?? defaults.passwordPlain,
  };
}

async function upsertCompany(
  prisma: PrismaClient,
  input: {
    name: string;
    slug: string;
    phone: string;
    industry: string;
  },
): Promise<CompanySummary> {
  return prisma.company.upsert({
    where: { slug: input.slug },
    update: {
      name: input.name,
      phone: input.phone,
      industry: input.industry,
      isActive: true,
      onboardingCompletedAt: new Date(),
    },
    create: {
      name: input.name,
      slug: input.slug,
      phone: input.phone,
      industry: input.industry,
      isActive: true,
      onboardingCompletedAt: new Date(),
    },
    select: {
      id: true,
      name: true,
      slug: true,
    },
  });
}

async function upsertUser(
  prisma: PrismaClient,
  input: {
    email: string;
    firstName: string;
    lastName: string;
    passwordHash: string;
    activeCompanyId: string;
    status: UserStatus;
    firstLoginRequired?: boolean;
    profileCompletedAt?: Date | null;
    lastLoginAt?: Date | null;
    lastActiveAt?: Date | null;
  },
): Promise<UserSummary> {
  const fullName = `${input.firstName} ${input.lastName}`.trim();

  return prisma.user.upsert({
    where: { email: input.email },
    update: {
      passwordHash: input.passwordHash,
      fullName,
      firstName: input.firstName,
      lastName: input.lastName,
      status: input.status,
      firstLoginRequired: input.firstLoginRequired ?? false,
      activeCompanyId: input.activeCompanyId,
      profileCompletedAt: input.profileCompletedAt ?? null,
      lastLoginAt: input.lastLoginAt ?? null,
      lastActiveAt: input.lastActiveAt ?? null,
      disabledAt: input.status === UserStatus.disabled ? new Date() : null,
    },
    create: {
      email: input.email,
      passwordHash: input.passwordHash,
      fullName,
      firstName: input.firstName,
      lastName: input.lastName,
      status: input.status,
      firstLoginRequired: input.firstLoginRequired ?? false,
      activeCompanyId: input.activeCompanyId,
      profileCompletedAt: input.profileCompletedAt ?? null,
      lastLoginAt: input.lastLoginAt ?? null,
      lastActiveAt: input.lastActiveAt ?? null,
      disabledAt: input.status === UserStatus.disabled ? new Date() : null,
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      activeCompanyId: true,
    },
  });
}

async function ensureMembership(
  prisma: PrismaClient,
  userId: string,
  companyId: string,
  role: 'owner' | 'admin' | 'member',
) {
  await prisma.userCompany.upsert({
    where: {
      userId_companyId: {
        userId,
        companyId,
      },
    },
    update: {
      role,
      isActive: true,
    },
    create: {
      userId,
      companyId,
      role,
      isActive: true,
    },
  });
}

async function ensureUserRole(
  prisma: PrismaClient,
  userId: string,
  roleId: string,
) {
  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId,
        roleId,
      },
    },
    update: {},
    create: {
      userId,
      roleId,
    },
  });
}

async function seedGenericWorkspaces(
  prisma: PrismaClient,
  input: {
    totalCompanies: number;
    passwordHash: string;
  },
) {
  const extrasToCreate = Math.max(input.totalCompanies - 2, 0);
  const companies: CompanySummary[] = [];
  const owners: UserSummary[] = [];

  for (let index = 1; index <= extrasToCreate; index += 1) {
    const padded = String(index).padStart(3, '0');
    const company = await upsertCompany(prisma, {
      name: `Seed Workspace ${padded}`,
      slug: `seed-workspace-${padded}`,
      phone: `+1-555-7${padded}`,
      industry: INDUSTRIES[index % INDUSTRIES.length],
    });

    const owner = await upsertUser(prisma, {
      email: `owner+${padded}${SEED_OWNER_EMAIL_DOMAIN}`,
      firstName: `Owner${padded}`,
      lastName: 'Seed',
      passwordHash: input.passwordHash,
      activeCompanyId: company.id,
      status: UserStatus.active,
      profileCompletedAt: new Date(),
      lastLoginAt: new Date(),
      lastActiveAt: new Date(),
    });

    await ensureMembership(prisma, owner.id, company.id, 'owner');
    await rbacProvisioning.provisionCompanyDefaults(prisma, company.id, owner.id);

    companies.push(company);
    owners.push(owner);
  }

  return { companies, owners };
}

async function seedPasswordResetTokens(
  prisma: PrismaClient,
  users: UserSummary[],
) {
  if (!users.length) {
    return;
  }

  await prisma.passwordResetToken.deleteMany({
    where: {
      userId: {
        in: users.map((user) => user.id),
      },
    },
  });

  await prisma.passwordResetToken.createMany({
    data: users.map((user, index) => {
      const createdAt = daysAgo(index % 14);
      const expiresAt = addHours(createdAt, 4 + (index % 6));
      const isUsed = index % 3 === 0;

      return {
        userId: user.id,
        tokenHash: hashToken(`seed-reset-${user.id}`),
        createdAt,
        expiresAt,
        usedAt: isUsed ? addHours(createdAt, 1) : null,
      };
    }),
    skipDuplicates: true,
  });
}

async function seedRichAcmeData(
  prisma: PrismaClient,
  input: {
    companyId: string;
    richRecordCount: number;
    users: UserSummary[];
  },
): Promise<RichDataset> {
  await cleanupAcmeSeedData(prisma, input.companyId);

  const accountRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const owner = input.users[index % input.users.length];
    const padded = String(index + 1).padStart(3, '0');

    return {
      companyId: input.companyId,
      ownerId: owner.id,
      type: 'company' as const,
      status: 'active' as const,
      name: `${SEED_ACCOUNT_PREFIX}${padded}`,
      email: `account${padded}${SEED_DATA_EMAIL_DOMAIN}`,
      phone: `+1555201${String(index + 1).padStart(4, '0')}`,
      source: CUSTOMER_SOURCES[index % CUSTOMER_SOURCES.length],
      taxNumber: `TAX-${padded}`,
      lastActivityAt: daysAgo(index % 20),
      createdAt: daysAgo(index % 45),
      updatedAt: daysAgo(index % 10),
    };
  });

  const personRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const owner = input.users[index % input.users.length];
    const padded = String(index + 1).padStart(3, '0');

    return {
      companyId: input.companyId,
      ownerId: owner.id,
      type: 'person' as const,
      status: 'active' as const,
      name: `${SEED_PERSON_PREFIX}${padded}`,
      firstName: `Seed${padded}`,
      lastName: `Person${padded}`,
      email: `person${padded}${SEED_DATA_EMAIL_DOMAIN}`,
      phone: `+1555301${String(index + 1).padStart(4, '0')}`,
      source: CUSTOMER_SOURCES[(index + 1) % CUSTOMER_SOURCES.length],
      lastActivityAt: daysAgo(index % 14),
      createdAt: daysAgo((index + 2) % 35),
      updatedAt: daysAgo(index % 9),
    };
  });

  const tagRows = Array.from({ length: input.richRecordCount }, (_, index) => ({
    companyId: input.companyId,
    name: `${SEED_TAG_PREFIX}${String(index + 1).padStart(3, '0')}`,
    color: TAG_COLORS[index % TAG_COLORS.length],
    createdAt: daysAgo(index % 30),
    updatedAt: daysAgo(index % 5),
  }));

  await prisma.customer.createMany({ data: accountRows });
  await prisma.customer.createMany({ data: personRows });
  await prisma.tag.createMany({ data: tagRows });

  const [accounts, people, tags] = await Promise.all([
    prisma.customer.findMany({
      where: {
        companyId: input.companyId,
        type: 'company',
        name: { startsWith: SEED_ACCOUNT_PREFIX },
        deletedAt: null,
      },
      orderBy: { name: 'asc' },
    }),
    prisma.customer.findMany({
      where: {
        companyId: input.companyId,
        type: 'person',
        name: { startsWith: SEED_PERSON_PREFIX },
        deletedAt: null,
      },
      orderBy: { name: 'asc' },
    }),
    prisma.tag.findMany({
      where: {
        companyId: input.companyId,
        name: { startsWith: SEED_TAG_PREFIX },
        deletedAt: null,
      },
      orderBy: { name: 'asc' },
    }),
  ]);

  const contactSplitIndex = Math.ceil(input.richRecordCount / 2);
  const contactsRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const padded = String(index + 1).padStart(3, '0');
    const customer =
      index < contactSplitIndex ? accounts[index] : people[index - contactSplitIndex];

    return {
      companyId: input.companyId,
      customerId: customer.id,
      firstName: `SeedContact${padded}`,
      lastName: `Link${padded}`,
      email: `contact${padded}${SEED_DATA_EMAIL_DOMAIN}`,
      phone: `+1555401${String(index + 1).padStart(4, '0')}`,
      title: `Seed Contact ${padded}`,
      isPrimary: true,
      createdAt: daysAgo(index % 18),
      updatedAt: daysAgo(index % 7),
    };
  });

  await prisma.contact.createMany({ data: contactsRows });

  const contacts = await prisma.contact.findMany({
    where: {
      companyId: input.companyId,
      firstName: { startsWith: 'SeedContact' },
      deletedAt: null,
    },
    orderBy: { email: 'asc' },
  });

  await prisma.customerTag.createMany({
    data: people.map((person, index) => ({
      customerId: person.id,
      tagId: tags[index % tags.length].id,
      createdAt: daysAgo(index % 12),
    })),
    skipDuplicates: true,
  });

  const dealRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const padded = String(index + 1).padStart(3, '0');
    const customer =
      index % 2 === 0
        ? people[index % people.length]
        : accounts[index % accounts.length];
    const owner = input.users[index % input.users.length];
    const stage = DEAL_STAGES[index % DEAL_STAGES.length];
    const updatedAt = daysAgo(index % 15);

    return {
      companyId: input.companyId,
      customerId: customer.id,
      ownerId: owner.id,
      title: `${SEED_DEAL_PREFIX}${padded}`,
      description: `Seed pipeline opportunity ${padded}`,
      stage,
      value: 1500 + index * 175,
      currency: index % 3 === 0 ? 'TRY' : 'USD',
      expectedCloseDate: addDays(new Date(), (index % 30) - 10),
      closedAt: stage === 'won' || stage === 'lost' ? updatedAt : null,
      lastActivityAt: updatedAt,
      createdAt: daysAgo(index % 40),
      updatedAt,
    };
  });

  await prisma.deal.createMany({ data: dealRows });

  const deals = await prisma.deal.findMany({
    where: {
      companyId: input.companyId,
      title: { startsWith: SEED_DEAL_PREFIX },
      deletedAt: null,
    },
    orderBy: { title: 'asc' },
  });

  await prisma.dealTag.createMany({
    data: deals.map((deal, index) => ({
      dealId: deal.id,
      tagId: tags[index % tags.length].id,
      createdAt: daysAgo(index % 8),
    })),
    skipDuplicates: true,
  });

  const taskRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const padded = String(index + 1).padStart(3, '0');
    const deal = deals[index % deals.length];
    const assignee = input.users[index % input.users.length];
    const status = TASK_STATUSES[index % TASK_STATUSES.length];
    const dueDate = addDays(new Date(), (index % 16) - 6);

    return {
      companyId: input.companyId,
      assigneeId: assignee.id,
      customerId: deal.customerId,
      dealId: deal.id,
      title: `${SEED_TASK_PREFIX}${padded}`,
      description: `Seed follow-up task ${padded}`,
      priority: TASK_PRIORITIES[index % TASK_PRIORITIES.length],
      status,
      dueDate,
      completedAt: status === 'done' ? addDays(dueDate, -1) : null,
      lastActivityAt: daysAgo(index % 10),
      overdueEventSentAt:
        status !== 'done' && dueDate < new Date() ? daysAgo(index % 3) : null,
      createdAt: daysAgo(index % 30),
      updatedAt: daysAgo(index % 6),
    };
  });

  await prisma.task.createMany({ data: taskRows });

  const tasks = await prisma.task.findMany({
    where: {
      companyId: input.companyId,
      title: { startsWith: SEED_TASK_PREFIX },
      deletedAt: null,
    },
    orderBy: { title: 'asc' },
  });

  await prisma.taskTag.createMany({
    data: tasks.map((task, index) => ({
      taskId: task.id,
      tagId: tags[index % tags.length].id,
      createdAt: daysAgo(index % 8),
    })),
    skipDuplicates: true,
  });

  const noteRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const entityType = NOTE_ENTITY_TYPES[index % NOTE_ENTITY_TYPES.length];
    const entityId =
      entityType === 'customer'
        ? people[index % people.length].id
        : entityType === 'deal'
          ? deals[index % deals.length].id
          : tasks[index % tasks.length].id;

    return {
      companyId: input.companyId,
      createdById: input.users[index % input.users.length].id,
      type: NOTE_TYPES[index % NOTE_TYPES.length],
      entityType,
      entityId,
      title: `${SEED_NOTE_PREFIX}${String(index + 1).padStart(3, '0')}`,
      content: `Seed note content ${String(index + 1).padStart(3, '0')}`,
      activityAt: daysAgo(index % 16),
      createdAt: daysAgo(index % 20),
      updatedAt: daysAgo(index % 5),
    };
  });

  await prisma.note.createMany({ data: noteRows });

  const notes = await prisma.note.findMany({
    where: {
      companyId: input.companyId,
      title: { startsWith: SEED_NOTE_PREFIX },
      deletedAt: null,
    },
    orderBy: { title: 'asc' },
  });

  const templateRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const padded = String(index + 1).padStart(3, '0');
    const channel = CHANNELS[index % CHANNELS.length];

    return {
      companyId: input.companyId,
      channel,
      name: `Seed Template ${padded}`,
      key: `${SEED_TEMPLATE_PREFIX}${padded}`,
      subject: channel === 'email' ? `Seed subject ${padded}` : null,
      body: `Seed template body ${padded}`,
      variablesSchema: { variables: ['name', 'stage'] },
      isActive: true,
      createdAt: daysAgo(index % 25),
      updatedAt: daysAgo(index % 4),
    };
  });

  await prisma.communicationTemplate.createMany({ data: templateRows });

  const templates = await prisma.communicationTemplate.findMany({
    where: {
      companyId: input.companyId,
      key: { startsWith: SEED_TEMPLATE_PREFIX },
      deletedAt: null,
    },
    orderBy: { key: 'asc' },
  });

  const workflowRuleRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const eventKey = WORKFLOW_EVENT_KEYS[index % WORKFLOW_EVENT_KEYS.length];
    const channel = eventKey === 'deal_stage_changed' ? 'sms' : 'email';
    const toSource = channel === 'sms' ? 'customer.phone' : 'customer.email';

    return {
      companyId: input.companyId,
      name: `${SEED_WORKFLOW_PREFIX}${String(index + 1).padStart(3, '0')}`,
      description: `Seed automation ${String(index + 1).padStart(3, '0')}`,
      eventKey,
      enabled: index % 7 !== 0,
      conditions: {
        minimumValue: 1000 + index * 25,
      },
      action: {
        type: 'sendMessage',
        channel,
        to: { source: toSource },
        body: `Seed workflow action ${String(index + 1).padStart(3, '0')}`,
      },
      createdById: input.users[index % input.users.length].id,
      runCount: 1 + (index % 9),
      lastRunAt: daysAgo(index % 12),
      createdAt: daysAgo(index % 35),
      updatedAt: daysAgo(index % 6),
    };
  });

  await prisma.workflowRule.createMany({ data: workflowRuleRows });

  const workflowRules = await prisma.workflowRule.findMany({
    where: {
      companyId: input.companyId,
      name: { startsWith: SEED_WORKFLOW_PREFIX },
      deletedAt: null,
    },
    orderBy: { name: 'asc' },
  });

  const workflowRunRows = Array.from({ length: input.richRecordCount }, (_, index) => ({
    workflowRuleId: workflowRules[index % workflowRules.length].id,
    companyId: input.companyId,
    status: WORKFLOW_RUN_STATUSES[index % WORKFLOW_RUN_STATUSES.length],
    eventSnapshot: {
      seed: true,
      record: index + 1,
    },
    result: {
      handled: index % 4 !== 0,
      reason: index % 4 === 0 ? 'seed-skip' : 'seed-ok',
    },
    errorMessage: index % 5 === 0 ? 'Seed workflow run warning' : null,
    createdAt: daysAgo(index % 18),
    finishedAt: daysAgo(index % 18),
  }));

  await prisma.workflowRun.createMany({ data: workflowRunRows });

  const workflowRuns = await prisma.workflowRun.findMany({
    where: {
      companyId: input.companyId,
      workflowRule: {
        name: { startsWith: SEED_WORKFLOW_PREFIX },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  const segmentRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const padded = String(index + 1).padStart(3, '0');
    const tag = tags[index % tags.length];
    const owner = input.users[index % input.users.length];

    return {
      companyId: input.companyId,
      createdById: owner.id,
      name: `${SEED_SEGMENT_PREFIX}${padded}`,
      description: `Seed audience segment ${padded}`,
      rules: {
        conditions: [
          { field: 'tagId', operator: 'equals', value: tag.id },
          { field: 'ownerId', operator: 'equals', value: owner.id },
        ],
      },
      lastPreviewCount: Math.max(1, index % 10),
      createdAt: daysAgo(index % 20),
      updatedAt: daysAgo(index % 4),
    };
  });

  await prisma.segment.createMany({ data: segmentRows });

  const segments = await prisma.segment.findMany({
    where: {
      companyId: input.companyId,
      name: { startsWith: SEED_SEGMENT_PREFIX },
      deletedAt: null,
    },
    orderBy: { name: 'asc' },
  });

  const campaignRows = Array.from({ length: input.richRecordCount }, (_, index) => {
    const padded = String(index + 1).padStart(3, '0');
    const template = templates[index % templates.length];
    const audienceType =
      CAMPAIGN_AUDIENCE_TYPES[index % CAMPAIGN_AUDIENCE_TYPES.length];
    const channel = CHANNELS[index % CHANNELS.length];

    return {
      companyId: input.companyId,
      createdById: input.users[index % input.users.length].id,
      segmentId:
        audienceType === 'segment'
          ? segments[index % segments.length].id
          : null,
      templateId: template.id,
      name: `${SEED_CAMPAIGN_PREFIX}${padded}`,
      channel,
      audienceType,
      manualAudience:
        audienceType === 'manual'
          ? {
              customerIds: [
                people[index % people.length].id,
                people[(index + 1) % people.length].id,
              ],
            }
          : undefined,
      subject: channel === 'email' ? `Seed campaign subject ${padded}` : null,
      body: `Seed campaign body ${padded}`,
      status: CAMPAIGN_STATUSES[index % CAMPAIGN_STATUSES.length],
      scheduledAt: index % 2 === 0 ? addDays(new Date(), index % 6) : null,
      launchedAt: index % 3 === 0 ? daysAgo(index % 5) : null,
      completedAt: index % 4 === 0 ? daysAgo(index % 3) : null,
      canceledAt: index % 11 === 0 ? daysAgo(1) : null,
      sentCount: 5 + (index % 9),
      failedCount: index % 4,
      lastError: index % 7 === 0 ? 'Seed campaign partial failure' : null,
      createdAt: daysAgo(index % 25),
      updatedAt: daysAgo(index % 5),
    };
  });

  await prisma.campaign.createMany({ data: campaignRows });

  const campaigns = await prisma.campaign.findMany({
    where: {
      companyId: input.companyId,
      name: { startsWith: SEED_CAMPAIGN_PREFIX },
      deletedAt: null,
    },
    orderBy: { name: 'asc' },
  });

  const communicationRows = Array.from(
    { length: input.richRecordCount },
    (_, index) => {
      const channel = CHANNELS[index % CHANNELS.length];
      const status = COMMUNICATION_STATUSES[index % COMMUNICATION_STATUSES.length];
      const customer = people[index % people.length];
      const contact = contacts[index % contacts.length];
      const deal = deals[index % deals.length];
      const task = tasks[index % tasks.length];
      const template = templates[index % templates.length];
      const workflowRule = workflowRules[index % workflowRules.length];
      const workflowRun = workflowRuns[index % workflowRuns.length];
      const campaign = campaigns[index % campaigns.length];
      const triggerSource = TRIGGER_SOURCES[index % TRIGGER_SOURCES.length];
      const createdAt = daysAgo(index % 18);
      const sentAt = status === 'queued' ? null : addHours(createdAt, 1);

      return {
        companyId: input.companyId,
        channel,
        status,
        triggerSource,
        provider: `seed-${channel}`,
        providerMessageId: `seed-${channel}-${String(index + 1).padStart(3, '0')}`,
        payloadSnapshot: {
          to:
            channel === 'sms'
              ? customer.phone
              : channel === 'email'
                ? customer.email
                : `device-${index + 1}`,
          subject: channel === 'email' ? `Seed message ${index + 1}` : null,
          body: `Seed communication payload ${index + 1}`,
        },
        providerResponse: {
          ok: status !== 'failed',
          seed: true,
        },
        errorCode: status === 'failed' ? 'SEED_FAIL' : null,
        errorMessage: status === 'failed' ? 'Seed delivery failed' : null,
        retryCount: status === 'failed' ? 1 : 0,
        nextRetryAt: status === 'failed' ? addHours(createdAt, 2) : null,
        lastAttemptAt: sentAt,
        requestId: `seed-request-${String(index + 1).padStart(3, '0')}`,
        createdById: input.users[index % input.users.length].id,
        templateId: template.id,
        campaignId: campaign.id,
        workflowRuleId: workflowRule.id,
        workflowRunId: workflowRun.id,
        customerId: customer.id,
        contactId: contact.id,
        dealId: deal.id,
        taskId: task.id,
        sentAt,
        deliveredAt: status === 'delivered' ? addHours(createdAt, 2) : null,
        failedAt: status === 'failed' ? addHours(createdAt, 1) : null,
        createdAt,
        updatedAt: createdAt,
      };
    },
  );

  await prisma.communicationRecord.createMany({ data: communicationRows });

  const communicationRecords = await prisma.communicationRecord.findMany({
    where: {
      companyId: input.companyId,
      provider: { startsWith: 'seed-' },
      deletedAt: null,
    },
    orderBy: { createdAt: 'desc' },
  });

  const auditLogRows = Array.from({ length: input.richRecordCount }, (_, index) => ({
    companyId: input.companyId,
    userId: input.users[index % input.users.length].id,
    action: `${SEED_AUDIT_PREFIX}${index % 2 === 0 ? 'sync' : 'view'}`,
    entity: index % 2 === 0 ? 'SeedCustomer' : 'SeedCampaign',
    entityId: people[index % people.length].id,
    route: `/seed/${index + 1}`,
    method: index % 2 === 0 ? 'POST' : 'GET',
    ip: `10.0.0.${(index % 30) + 10}`,
    userAgent: 'seed-runner',
    requestId: `seed-audit-${String(index + 1).padStart(3, '0')}`,
    metadata: {
      seed: true,
      index: index + 1,
    },
    createdAt: daysAgo(index % 14),
  }));

  await prisma.auditLog.createMany({ data: auditLogRows });

  const auditLogs = await prisma.auditLog.findMany({
    where: {
      companyId: input.companyId,
      action: { startsWith: SEED_AUDIT_PREFIX },
    },
    orderBy: { createdAt: 'desc' },
  });

  return {
    accounts,
    people,
    contacts,
    deals,
    tasks,
    notes,
    tags,
    templates,
    workflowRules,
    workflowRuns,
    segments,
    campaigns,
    communicationRecords,
    auditLogs,
  };
}

async function cleanupAcmeSeedData(prisma: PrismaClient, companyId: string) {
  await prisma.communicationRecord.deleteMany({
    where: {
      companyId,
      provider: { startsWith: 'seed-' },
    },
  });

  await prisma.workflowRun.deleteMany({
    where: {
      companyId,
      workflowRule: {
        name: { startsWith: SEED_WORKFLOW_PREFIX },
      },
    },
  });

  await prisma.campaign.deleteMany({
    where: {
      companyId,
      name: { startsWith: SEED_CAMPAIGN_PREFIX },
    },
  });

  await prisma.segment.deleteMany({
    where: {
      companyId,
      name: { startsWith: SEED_SEGMENT_PREFIX },
    },
  });

  await prisma.workflowRule.deleteMany({
    where: {
      companyId,
      name: { startsWith: SEED_WORKFLOW_PREFIX },
    },
  });

  await prisma.communicationTemplate.deleteMany({
    where: {
      companyId,
      key: { startsWith: SEED_TEMPLATE_PREFIX },
    },
  });

  await prisma.taskTag.deleteMany({
    where: {
      task: {
        companyId,
        title: { startsWith: SEED_TASK_PREFIX },
      },
    },
  });

  await prisma.dealTag.deleteMany({
    where: {
      deal: {
        companyId,
        title: { startsWith: SEED_DEAL_PREFIX },
      },
    },
  });

  await prisma.customerTag.deleteMany({
    where: {
      OR: [
        {
          customer: {
            companyId,
            name: { startsWith: SEED_PERSON_PREFIX },
          },
        },
        {
          tag: {
            companyId,
            name: { startsWith: SEED_TAG_PREFIX },
          },
        },
      ],
    },
  });

  await prisma.note.deleteMany({
    where: {
      companyId,
      OR: [
        { title: { startsWith: SEED_NOTE_PREFIX } },
        { content: { startsWith: 'Seed note content ' } },
      ],
    },
  });

  await prisma.contact.deleteMany({
    where: {
      companyId,
      firstName: { startsWith: 'SeedContact' },
    },
  });

  await prisma.task.deleteMany({
    where: {
      companyId,
      title: { startsWith: SEED_TASK_PREFIX },
    },
  });

  await prisma.deal.deleteMany({
    where: {
      companyId,
      title: { startsWith: SEED_DEAL_PREFIX },
    },
  });

  await prisma.customer.deleteMany({
    where: {
      companyId,
      OR: [
        { name: { startsWith: SEED_ACCOUNT_PREFIX } },
        { name: { startsWith: SEED_PERSON_PREFIX } },
      ],
    },
  });

  await prisma.tag.deleteMany({
    where: {
      companyId,
      name: { startsWith: SEED_TAG_PREFIX },
    },
  });

  await prisma.auditLog.deleteMany({
    where: {
      companyId,
      action: { startsWith: SEED_AUDIT_PREFIX },
    },
  });
}

function daysAgo(days: number) {
  return addDays(new Date(), -days);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addHours(date: Date, hours: number) {
  const next = new Date(date);
  next.setHours(next.getHours() + hours);
  return next;
}
