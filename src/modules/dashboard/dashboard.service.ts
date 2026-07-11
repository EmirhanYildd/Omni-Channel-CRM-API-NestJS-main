import { BadRequestException, Injectable } from '@nestjs/common';
import { DealStage } from '@prisma/client';
import { RequestContextService } from '../../common/logger/request-context.service';
import { ScopeAccessService } from '../../common/rbac/scope-access.service';
import { PrismaService } from '../../prisma/prisma.service';

type PipelineBucket = {
  id: string;
  label: string;
  totalValue: number;
  count: number;
  items: Array<{
    id: string;
    title: string;
    customerName: string;
    value: number;
    currency: string | null;
  }>;
};

type DashboardFilters = {
  customerWhere: Record<string, unknown>;
  contactWhere: Record<string, unknown>;
  dealWhere: Record<string, unknown>;
  taskWhere: Record<string, unknown>;
  communicationWhere: Record<string, unknown>;
};

const DASHBOARD_ITEM_LIMIT = 5;

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
  ) {}

  async getSummary() {
    const companyId = this.requireCompanyId();
    const userId = this.ctx.getUserId();

    const [
      roles,
      todayStart,
      sevenDaysAgo,
      monthStart,
      filters,
      hasOwnScopedData,
    ] = await Promise.all([
      userId
        ? this.prisma.userRole.findMany({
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
                select: { name: true },
              },
            },
          })
        : Promise.resolve([]),
      Promise.resolve(this.startOfToday()),
      Promise.resolve(new Date(Date.now() - 1000 * 60 * 60 * 24 * 7)),
      Promise.resolve(this.startOfMonth()),
      this.buildFilters(),
      this.hasOwnScopedData(),
    ]);

    const roleNames = roles.map((assignment) => assignment.role.name);
    const variant = roleNames.includes('Super Admin')
      ? 'super_admin'
      : roleNames.includes('Manager')
        ? 'manager'
        : 'representative';

    const [
      totalUsers,
      activeUsers,
      totalCustomers,
      totalPeople,
      totalContacts,
      sentMessages7d,
      openDeals,
      openDealValues,
      wonDealsThisMonth,
      totalDeals,
    ] = await Promise.all([
      hasOwnScopedData && userId
        ? Promise.resolve(1)
        : this.prisma.userCompany.count({ where: { companyId } }),
      hasOwnScopedData && userId
        ? Promise.resolve(1)
        : this.prisma.userCompany.count({
            where: { companyId, isActive: true, user: { status: 'active' } },
          }),
      this.prisma.customer.count({
        where: { companyId, deletedAt: null, ...filters.customerWhere },
      }),
      this.prisma.customer.count({
        where: {
          companyId,
          type: 'person',
          deletedAt: null,
          ...filters.customerWhere,
        },
      }),
      this.prisma.contact.count({
        where: { companyId, deletedAt: null, ...filters.contactWhere },
      }),
      this.prisma.communicationRecord.count({
        where: {
          companyId,
          status: 'sent',
          createdAt: { gte: sevenDaysAgo },
          deletedAt: null,
          ...filters.communicationWhere,
        },
      }),
      this.prisma.deal.count({
        where: {
          companyId,
          deletedAt: null,
          stage: { notIn: ['won', 'lost'] },
          ...filters.dealWhere,
        },
      }),
      this.prisma.deal.findMany({
        where: {
          companyId,
          deletedAt: null,
          stage: { notIn: ['won', 'lost'] },
          value: { not: null },
          ...filters.dealWhere,
        },
        select: { value: true },
      }),
      this.prisma.deal.findMany({
        where: {
          companyId,
          deletedAt: null,
          stage: 'won',
          updatedAt: { gte: monthStart },
          value: { not: null },
          ...filters.dealWhere,
        },
        select: { value: true },
      }),
      this.prisma.deal.count({
        where: {
          companyId,
          deletedAt: null,
          ...filters.dealWhere,
        },
      }),
    ]);

    const recentAdminActions = await this.prisma.auditLog.findMany({
      where: {
        companyId,
        action: {
          in: ['user:create', 'user:update', 'role:create', 'role:update'],
        },
      },
      orderBy: { createdAt: 'desc' },
      take: DASHBOARD_ITEM_LIMIT,
    });

    const pipelineValue = openDealValues.reduce(
      (total, deal) => total + (deal.value ?? 0),
      0,
    );
    const wonThisMonth = wonDealsThisMonth.reduce(
      (total, deal) => total + (deal.value ?? 0),
      0,
    );
    const conversionRate = totalDeals
      ? Number(((wonDealsThisMonth.length / totalDeals) * 100).toFixed(1))
      : 0;

    const managerData = await this.buildManagerData(
      companyId,
      todayStart,
      sevenDaysAgo,
      filters,
      hasOwnScopedData,
    );
    const representativeData = userId
      ? await this.buildRepresentativeData(companyId, userId, todayStart)
      : null;

    return {
      variant,
      shared: {
        totalUsers,
        activeUsers,
        totalCustomers,
        totalPeople,
        totalContacts,
        sentMessages7d,
        openDeals,
        pipelineValue,
        wonThisMonth,
        wonDealsThisMonthCount: wonDealsThisMonth.length,
        conversionRate,
      },
      superAdmin:
        variant === 'super_admin'
          ? {
              recentAdminActions,
            }
          : null,
      manager:
        variant === 'manager' || variant === 'super_admin' ? managerData : null,
      representative:
        variant === 'representative' ||
        variant === 'manager' ||
        variant === 'super_admin'
          ? representativeData
          : null,
    };
  }

  private async buildManagerData(
    companyId: string,
    todayStart: Date,
    sevenDaysAgo: Date,
    filters: DashboardFilters,
    hasOwnScopedData: boolean,
  ) {
    const [
      newCustomers7d,
      newPeople7d,
      openDeals,
      tasksDueToday,
      pipelineSnapshot,
      recentActivity,
      pipelineDeals,
      upcomingTasks,
      recentContacts,
      wonDeals,
    ] = await Promise.all([
      this.prisma.customer.count({
        where: {
          companyId,
          createdAt: { gte: sevenDaysAgo },
          deletedAt: null,
          ...filters.customerWhere,
        },
      }),
      this.prisma.customer.count({
        where: {
          companyId,
          type: 'person',
          createdAt: { gte: sevenDaysAgo },
          deletedAt: null,
          ...filters.customerWhere,
        },
      }),
      this.prisma.deal.count({
        where: {
          companyId,
          deletedAt: null,
          stage: { notIn: ['won', 'lost'] },
          ...filters.dealWhere,
        },
      }),
      this.prisma.task.count({
        where: {
          companyId,
          deletedAt: null,
          dueDate: { gte: todayStart },
          status: { in: ['todo', 'in_progress'] },
          ...filters.taskWhere,
        },
      }),
      this.prisma.deal.groupBy({
        by: ['stage'],
        where: { companyId, deletedAt: null, ...filters.dealWhere },
        orderBy: { stage: 'asc' },
        _count: { _all: true },
      }),
      hasOwnScopedData
        ? Promise.resolve([])
        : this.prisma.auditLog.findMany({
            where: { companyId },
            orderBy: { createdAt: 'desc' },
            take: DASHBOARD_ITEM_LIMIT,
          }),
      this.prisma.deal.findMany({
        where: { companyId, deletedAt: null, ...filters.dealWhere },
        include: {
          customer: { select: { name: true } },
        },
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
        take: 40,
      }),
      this.prisma.task.findMany({
        where: {
          companyId,
          deletedAt: null,
          dueDate: { not: null },
          status: { in: ['todo', 'in_progress'] },
          ...filters.taskWhere,
        },
        include: {
          assignee: {
            select: { id: true, fullName: true },
          },
        },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        take: DASHBOARD_ITEM_LIMIT,
      }),
      this.prisma.customer.findMany({
        where: {
          companyId,
          type: 'person',
          deletedAt: null,
          ...filters.customerWhere,
        },
        orderBy: { createdAt: 'desc' },
        take: DASHBOARD_ITEM_LIMIT,
      }),
      this.prisma.deal.findMany({
        where: {
          companyId,
          deletedAt: null,
          stage: 'won',
          ...filters.dealWhere,
        },
        select: {
          value: true,
          owner: {
            select: { id: true, fullName: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      }),
    ]);

    return {
      newCustomers7d,
      newPeople7d,
      openDeals,
      tasksDueToday,
      pipelineSnapshot,
      pipelineBoard: this.buildPipelineBoard(pipelineDeals),
      recentActivity,
      upcomingTasks,
      recentContacts,
      topPerformers: this.buildTopPerformers(wonDeals),
    };
  }

  private async buildRepresentativeData(
    companyId: string,
    userId: string,
    todayStart: Date,
  ) {
    const [
      myTasks,
      overdueTasks,
      myPeople,
      myDealsByStage,
      recentCommunications,
    ] = await this.prisma.$transaction([
      this.prisma.task.findMany({
        where: {
          companyId,
          assigneeId: userId,
          deletedAt: null,
          dueDate: { gte: todayStart },
          status: { in: ['todo', 'in_progress'] },
        },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        take: DASHBOARD_ITEM_LIMIT,
      }),
      this.prisma.task.findMany({
        where: {
          companyId,
          assigneeId: userId,
          deletedAt: null,
          dueDate: { lt: todayStart },
          status: { in: ['todo', 'in_progress'] },
        },
        orderBy: { dueDate: 'asc' },
        take: DASHBOARD_ITEM_LIMIT,
      }),
      this.prisma.customer.findMany({
        where: {
          companyId,
          ownerId: userId,
          type: 'person',
          deletedAt: null,
        },
        orderBy: { createdAt: 'desc' },
        take: DASHBOARD_ITEM_LIMIT,
      }),
      this.prisma.deal.groupBy({
        by: ['stage'],
        where: {
          companyId,
          ownerId: userId,
          deletedAt: null,
        },
        orderBy: { stage: 'asc' },
        _count: { _all: true },
      }),
      this.prisma.communicationRecord.findMany({
        where: {
          companyId,
          createdById: userId,
          deletedAt: null,
        },
        orderBy: { createdAt: 'desc' },
        take: DASHBOARD_ITEM_LIMIT,
      }),
    ]);

    return {
      myTasks,
      overdueTasks,
      myPeople,
      myDealsByStage,
      recentCommunications,
    };
  }

  private buildPipelineBoard(
    deals: Array<{
      id: string;
      title: string;
      value: number | null;
      currency: string | null;
      stage: DealStage;
      customer: { name: string };
    }>,
  ): PipelineBucket[] {
    const stageDefinitions: Array<{
      id: string;
      label: string;
      stages: DealStage[];
    }> = [
      {
        id: 'lead',
        label: 'Lead',
        stages: [DealStage.new, DealStage.contacted],
      },
      { id: 'qualified', label: 'Qualified', stages: [DealStage.qualified] },
      { id: 'proposal', label: 'Proposal', stages: [DealStage.proposal_sent] },
      {
        id: 'negotiation',
        label: 'Negotiation',
        stages: [DealStage.negotiation],
      },
      { id: 'won', label: 'Won', stages: [DealStage.won] },
      { id: 'lost', label: 'Lost', stages: [DealStage.lost] },
    ];

    return stageDefinitions.map((definition) => {
      const stageDeals = deals.filter((deal) =>
        definition.stages.includes(deal.stage),
      );

      return {
        id: definition.id,
        label: definition.label,
        totalValue: stageDeals.reduce(
          (total, deal) => total + (deal.value ?? 0),
          0,
        ),
        count: stageDeals.length,
        items: stageDeals.slice(0, DASHBOARD_ITEM_LIMIT).map((deal) => ({
          id: deal.id,
          title: deal.title,
          customerName: deal.customer.name,
          value: deal.value ?? 0,
          currency: deal.currency,
        })),
      };
    });
  }

  private buildTopPerformers(
    deals: Array<{
      value: number | null;
      owner: { id: string; fullName: string } | null;
    }>,
  ) {
    const performanceMap = new Map<
      string,
      {
        userId: string;
        fullName: string;
        dealsClosed: number;
        totalValue: number;
      }
    >();

    for (const deal of deals) {
      if (!deal.owner) {
        continue;
      }

      const existing = performanceMap.get(deal.owner.id) ?? {
        userId: deal.owner.id,
        fullName: deal.owner.fullName,
        dealsClosed: 0,
        totalValue: 0,
      };

      existing.dealsClosed += 1;
      existing.totalValue += deal.value ?? 0;
      performanceMap.set(deal.owner.id, existing);
    }

    return Array.from(performanceMap.values())
      .sort((left, right) => right.totalValue - left.totalValue)
      .slice(0, 5);
  }

  private async buildFilters(): Promise<DashboardFilters> {
    return {
      customerWhere: await this.scopeAccess.getCustomerWhere(),
      contactWhere: await this.scopeAccess.getContactWhere(),
      dealWhere: await this.scopeAccess.getDealWhere(),
      taskWhere: await this.scopeAccess.getTaskWhere(),
      communicationWhere: await this.scopeAccess.getCommunicationWhere(),
    };
  }

  private async hasOwnScopedData() {
    const userId = this.ctx.getUserId();
    if (!userId) {
      return false;
    }

    const scopes = await Promise.all([
      this.scopeAccess.isOwnScope('customer'),
      this.scopeAccess.isOwnScope('deal'),
      this.scopeAccess.isOwnScope('task'),
      this.scopeAccess.isOwnScope('communication'),
    ]);

    return scopes.some(Boolean);
  }

  private startOfToday() {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date;
  }

  private startOfMonth() {
    const date = new Date();
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company context bulunamadi.');
    }

    return companyId;
  }
}
