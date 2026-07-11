import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestContextService } from '../common/logger/request-context.service';
import { CreateWorkflowRuleDto } from './dto/create-workflow-rule.dto';
import { UpdateWorkflowRuleDto } from './dto/update-workflow-rule.dto';
import { PaginationDto } from 'src/common/dto/pagination.dto';
import { ListWorkflowRulesDto } from './dto/list-workflow-rules.dto';

@Injectable()
export class WorkflowRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
  ) {}

  async create(dto: CreateWorkflowRuleDto) {
    const store = this.ctx.get();

    return this.prisma.workflowRule.create({
      data: {
        companyId: store.companyId!,
        name: dto.name,
        description: dto.description ?? null,
        eventKey: dto.eventKey as any,
        enabled: dto.enabled ?? true,
        conditions: dto.conditions ?? undefined,
        action: dto.action,
        createdById: store.userId ?? null,
      },
    });
  }

  async list(query: ListWorkflowRulesDto) {
    const store = this.ctx.get();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const where = {
      companyId: store.companyId!,
      deletedAt: null,
      ...(query.eventKey ? { eventKey: query.eventKey as any } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.workflowRule.findMany({
        where,
        orderBy: { createdAt: query.order ?? 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.workflowRule.count({ where }),
    ]);

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getById(id: string) {
    const store = this.ctx.get();
    const rule = await this.prisma.workflowRule.findFirst({
      where: { id, companyId: store.companyId!, deletedAt: null },
    });
    if (!rule) throw new NotFoundException('WorkflowRule not found');
    return rule;
  }

  async update(id: string, dto: UpdateWorkflowRuleDto) {
    await this.getById(id);

    return this.prisma.workflowRule.update({
      where: { id },
      data: {
        name: dto.name ?? undefined,
        description: dto.description ?? undefined,
        enabled: dto.enabled ?? undefined,
        eventKey: (dto.eventKey as any) ?? undefined,
        conditions: dto.conditions ?? undefined,
        action: dto.action ?? undefined,
      },
    });
  }

  async remove(id: string) {
    await this.getById(id);

    return this.prisma.workflowRule.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async listRuns(workflowRuleId: string, query: PaginationDto) {
    const rule = await this.getById(workflowRuleId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const where = { workflowRuleId: rule.id };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.workflowRun.findMany({
        where,
        orderBy: { createdAt: query.order ?? 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.workflowRun.count({ where }),
    ]);

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getRunById(runId: string) {
    const store = this.ctx.get();
    const run = await this.prisma.workflowRun.findFirst({
      where: {
        id: runId,
        companyId: store.companyId!,
      },
      include: {
        workflowRule: {
          select: { id: true, name: true, eventKey: true },
        },
        communicationRecords: true,
      },
    });

    if (!run) throw new NotFoundException('WorkflowRun not found');
    return run;
  }
}
