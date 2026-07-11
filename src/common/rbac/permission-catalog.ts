export const ALL_PERMISSION_KEYS = [
  'dashboard:read',
  'profile:update',
  'company:update',
  'search:read',
  'customer:create',
  'customer:read',
  'customer:update',
  'customer:delete',
  'customer:assign',
  'customer:export',
  'contact:create',
  'contact:read',
  'contact:update',
  'contact:delete',
  'deal:create',
  'deal:read',
  'deal:update',
  'deal:delete',
  'deal:assign',
  'task:create',
  'task:read',
  'task:update',
  'task:delete',
  'task:assign',
  'note:create',
  'note:read',
  'note:update',
  'note:delete',
  'tag:create',
  'tag:read',
  'tag:update',
  'tag:delete',
  'communication:create',
  'communication:read',
  'communication:update',
  'communication:send',
  'template:create',
  'template:read',
  'template:update',
  'template:delete',
  'workflow:read',
  'workflow:manage',
  'segment:create',
  'segment:read',
  'segment:update',
  'segment:delete',
  'campaign:create',
  'campaign:read',
  'campaign:update',
  'campaign:delete',
  'campaign:send',
  'user:create',
  'user:read',
  'user:update',
  'user:disable',
  'role:create',
  'role:read',
  'role:update',
  'role:delete',
  'audit:read',
  'report:read',
] as const;

export type PermissionKey = (typeof ALL_PERMISSION_KEYS)[number];

export type ModuleScope = 'own' | 'team' | 'all';

export type ScopePolicy = {
  customer: ModuleScope;
  deal: ModuleScope;
  task: ModuleScope;
  communication: ModuleScope;
  segment: ModuleScope;
  campaign: ModuleScope;
  report: ModuleScope;
};

export const fullAccessScopePolicy: ScopePolicy = {
  customer: 'all',
  deal: 'all',
  task: 'all',
  communication: 'all',
  segment: 'all',
  campaign: 'all',
  report: 'all',
};

export const managerScopePolicy: ScopePolicy = {
  customer: 'all',
  deal: 'all',
  task: 'all',
  communication: 'all',
  segment: 'all',
  campaign: 'all',
  report: 'all',
};

export const representativeScopePolicy: ScopePolicy = {
  customer: 'own',
  deal: 'own',
  task: 'own',
  communication: 'own',
  segment: 'own',
  campaign: 'own',
  report: 'own',
};
