import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestContextService } from '../logger/request-context.service';
import type { ModuleScope, ScopePolicy } from './permission-catalog';

export type ScopedModuleKey = keyof ScopePolicy;

const SCOPE_PRIORITY: Record<ModuleScope, number> = {
  own: 1,
  team: 2,
  all: 3,
};

@Injectable()
export class ScopeAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
  ) {}

  async getModuleScope(moduleKey: ScopedModuleKey): Promise<ModuleScope> {
    const access = await this.loadAccessContext();
    return access.scopes[moduleKey] ?? 'all';
  }

  async getAccessContext() {
    return this.loadAccessContext();
  }

  async hasPermission(permissionKey: string) {
    const access = await this.loadAccessContext();
    return access.permissions.has(permissionKey);
  }

  async requirePermission(permissionKey: string) {
    const allowed = await this.hasPermission(permissionKey);

    if (!allowed) {
      throw new ForbiddenException(
        `Bu islem icin ${permissionKey} izni gerekli.`,
      );
    }
  }

  async isOwnScope(moduleKey: ScopedModuleKey) {
    return (await this.getModuleScope(moduleKey)) === 'own';
  }

  async getCustomerWhere(): Promise<Prisma.CustomerWhereInput> {
    return this.buildOwnWhere('customer', (userId) => ({ ownerId: userId }));
  }

  async getContactWhere(): Promise<Prisma.ContactWhereInput> {
    return this.buildOwnWhere('customer', (userId) => ({
      customer: {
        ownerId: userId,
      },
    }));
  }

  async getDealWhere(): Promise<Prisma.DealWhereInput> {
    return this.buildOwnWhere('deal', (userId) => ({ ownerId: userId }));
  }

  async getTaskWhere(): Promise<Prisma.TaskWhereInput> {
    return this.buildOwnWhere('task', (userId) => ({ assigneeId: userId }));
  }

  async getCommunicationWhere(): Promise<Prisma.CommunicationRecordWhereInput> {
    return this.buildOwnWhere('communication', (userId) => ({
      createdById: userId,
    }));
  }

  async getSegmentWhere(): Promise<Prisma.SegmentWhereInput> {
    return this.buildOwnWhere('segment', (userId) => ({ createdById: userId }));
  }

  async getCampaignWhere(): Promise<Prisma.CampaignWhereInput> {
    return this.buildOwnWhere('campaign', (userId) => ({ createdById: userId }));
  }

  async assertCurrentUserScope(
    moduleKey: ScopedModuleKey,
    targetUserId: string,
    message: string,
  ) {
    if ((await this.getModuleScope(moduleKey)) !== 'own') {
      return;
    }

    if (targetUserId !== this.requireUserId()) {
      throw new ForbiddenException(message);
    }
  }

  private async loadAccessContext() {
    const store = this.ctx.get();
    const cachedScopes = store.effectiveScopes;
    const cachedPermissions = store.effectivePermissions;

    if (cachedScopes && cachedPermissions) {
      return {
        permissions: new Set(cachedPermissions),
        scopes: cachedScopes,
      };
    }

    const userId = store.userId;
    const companyId = store.companyId;

    if (!userId || !companyId) {
      return {
        permissions: new Set<string>(),
        scopes: {} as Partial<Record<ScopedModuleKey, ModuleScope>>,
      };
    }

    const assignments = await this.prisma.userRole.findMany({
      where: {
        userId,
        role: {
          companyId,
          deletedAt: null,
          isActive: true,
        },
      },
      select: {
        role: {
          select: {
            scopePolicy: true,
            rolePermissions: {
              select: {
                permission: {
                  select: {
                    key: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const permissions = new Set<string>();
    const scopes: Partial<Record<ScopedModuleKey, ModuleScope>> = {};

    for (const assignment of assignments) {
      for (const permission of assignment.role.rolePermissions) {
        permissions.add(permission.permission.key);
      }

      const scopePolicy = this.readScopePolicy(assignment.role.scopePolicy);
      for (const [moduleKey, scope] of Object.entries(scopePolicy)) {
        const typedModuleKey = moduleKey as ScopedModuleKey;
        const current = scopes[typedModuleKey];

        if (!current || SCOPE_PRIORITY[scope] > SCOPE_PRIORITY[current]) {
          scopes[typedModuleKey] = scope;
        }
      }
    }

    this.ctx.set({
      effectivePermissions: Array.from(permissions),
      effectiveScopes: scopes,
    });

    return { permissions, scopes };
  }

  private buildOwnWhere<T>(
    moduleKey: ScopedModuleKey,
    factory: (userId: string) => T,
  ): Promise<T> {
    return this.getModuleScope(moduleKey).then((scope) => {
      if (scope !== 'own') {
        return {} as T;
      }

      return factory(this.requireUserId());
    });
  }

  private readScopePolicy(value: unknown): Partial<Record<ScopedModuleKey, ModuleScope>> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    const result: Partial<Record<ScopedModuleKey, ModuleScope>> = {};

    for (const [moduleKey, scope] of Object.entries(value)) {
      if (scope === 'own' || scope === 'team' || scope === 'all') {
        result[moduleKey as ScopedModuleKey] = scope;
      }
    }

    return result;
  }

  private requireUserId() {
    const userId = this.ctx.getUserId();

    if (!userId) {
      throw new BadRequestException('User context bulunamadi.');
    }

    return userId;
  }
}
