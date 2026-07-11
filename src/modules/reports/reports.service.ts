import { BadRequestException, Injectable } from '@nestjs/common';
import { RequestContextService } from '../../common/logger/request-context.service';
import { ScopeAccessService } from '../../common/rbac/scope-access.service';
import { PrismaService } from '../../prisma/prisma.service';

type ReportFilters = {
  customerWhere: Record<string, unknown>;
  dealWhere: Record<string, unknown>;
  taskWhere: Record<string, unknown>;
  communicationWhere: Record<string, unknown>;
  campaignWhere: Record<string, unknown>;
};

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
  ) {}

  async getOverview() {
    const companyId = this.requireCompanyId();
    const sevenDaysAgo = new Date(Date.now() - 1000 * 60 * 60 * 24 * 7);
    const filters = await this.buildReportFilters();

    const [
      totals,
      pipelineByStage,
      taskStatus,
      communicationByChannel,
      campaignStatus,
      recentCampaigns,
      wonDeals,
    ] = await Promise.all([
      this.loadTotals(companyId, sevenDaysAgo, filters),
      this.prisma.deal.groupBy({
        by: ['stage'],
        where: { companyId, deletedAt: null, ...filters.dealWhere },
        _count: { _all: true },
        _sum: { value: true },
        orderBy: { stage: 'asc' },
      }),
      this.prisma.task.groupBy({
        by: ['status'],
        where: { companyId, deletedAt: null, ...filters.taskWhere },
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
      this.prisma.communicationRecord.groupBy({
        by: ['channel', 'status'],
        where: { companyId, deletedAt: null, ...filters.communicationWhere },
        _count: { _all: true },
        orderBy: [{ channel: 'asc' }, { status: 'asc' }],
      }),
      this.prisma.campaign.groupBy({
        by: ['status'],
        where: { companyId, deletedAt: null, ...filters.campaignWhere },
        _count: { _all: true },
        orderBy: { status: 'asc' },
      }),
      this.prisma.campaign.findMany({
        where: { companyId, deletedAt: null, ...filters.campaignWhere },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          name: true,
          status: true,
          channel: true,
          sentCount: true,
          failedCount: true,
          scheduledAt: true,
          launchedAt: true,
          createdAt: true,
        },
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
          owner: { select: { id: true, fullName: true } },
        },
        take: 50,
      }),
    ]);

    return {
      totals,
      pipelineByStage: pipelineByStage.map((item) => ({
        stage: item.stage,
        count: item._count._all,
        value: item._sum.value ?? 0,
      })),
      taskStatus: taskStatus.map((item) => ({
        status: item.status,
        count: item._count._all,
      })),
      communicationByChannel: communicationByChannel.map((item) => ({
        channel: item.channel,
        status: item.status,
        count: item._count._all,
      })),
      campaignStatus: campaignStatus.map((item) => ({
        status: item.status,
        count: item._count._all,
      })),
      topPerformers: this.buildTopPerformers(wonDeals),
      recentCampaigns,
    };
  }

  private async loadTotals(
    companyId: string,
    sevenDaysAgo: Date,
    filters: ReportFilters,
  ) {
    const [
      peopleCount,
      accountCount,
      openDeals,
      openDealValues,
      overdueTasks,
      sentMessages7d,
    ] = await this.prisma.$transaction([
      this.prisma.customer.count({
        where: {
          companyId,
          type: 'person',
          deletedAt: null,
          ...filters.customerWhere,
        },
      }),
      this.prisma.customer.count({
        where: {
          companyId,
          type: 'company',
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
      this.prisma.task.count({
        where: {
          companyId,
          deletedAt: null,
          dueDate: { lt: new Date() },
          status: { in: ['todo', 'in_progress'] },
          ...filters.taskWhere,
        },
      }),
      this.prisma.communicationRecord.count({
        where: {
          companyId,
          deletedAt: null,
          status: 'sent',
          createdAt: { gte: sevenDaysAgo },
          ...filters.communicationWhere,
        },
      }),
    ]);

    return {
      peopleCount,
      accountCount,
      openDeals,
      pipelineValue: openDealValues.reduce(
        (total, deal) => total + (deal.value ?? 0),
        0,
      ),
      overdueTasks,
      sentMessages7d,
    };
  }

  private buildTopPerformers(
    deals: Array<{
      value: number | null;
      owner: { id: string; fullName: string } | null;
    }>,
  ) {
    const buckets = new Map<
      string,
      { userId: string; fullName: string; dealsClosed: number; totalValue: number }
    >();

    for (const deal of deals) {
      if (!deal.owner) {
        continue;
      }

      const current = buckets.get(deal.owner.id) ?? {
        userId: deal.owner.id,
        fullName: deal.owner.fullName,
        dealsClosed: 0,
        totalValue: 0,
      };

      current.dealsClosed += 1;
      current.totalValue += deal.value ?? 0;
      buckets.set(deal.owner.id, current);
    }

    return Array.from(buckets.values())
      .sort((left, right) => right.totalValue - left.totalValue)
      .slice(0, 5);
  }

  private async buildReportFilters(): Promise<ReportFilters> {
    const ownScope = await this.scopeAccess.isOwnScope('report');

    if (!ownScope) {
      return {
        customerWhere: {},
        dealWhere: {},
        taskWhere: {},
        communicationWhere: {},
        campaignWhere: {},
      };
    }

    const userId = this.requireUserId();

    return {
      customerWhere: { ownerId: userId },
      dealWhere: { ownerId: userId },
      taskWhere: { assigneeId: userId },
      communicationWhere: { createdById: userId },
      campaignWhere: { createdById: userId },
    };
  }

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company context bulunamadi.');
    }

    return companyId;
  }

  private requireUserId() {
    const userId = this.ctx.getUserId();
    if (!userId) {
      throw new BadRequestException('User context bulunamadi.');
    }

    return userId;
  }
}
