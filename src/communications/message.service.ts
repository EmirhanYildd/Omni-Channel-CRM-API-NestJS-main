import { BadRequestException, Injectable } from '@nestjs/common';
import { RequestContextService } from '../common/logger/request-context.service';
import { ScopeAccessService } from '../common/rbac/scope-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { calcNextRetryAt } from './constants/communication.constants';
import { ListCommunicationsDto } from './dto/list-communications.dto';
import { CommunicationChannel, SendDto } from './dto/send.dto';
import { ProvidersRegistry } from './providers/registry';

@Injectable()
export class MessageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProvidersRegistry,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
  ) {}

  async sendManual(
    dto: SendDto,
    meta?: {
      companyId: string;
      userId?: string | null;
      requestId?: string | null;
      triggerSource?: 'manual' | 'workflow' | 'campaign';
      campaignId?: string | null;
      templateId?: string | null;
      workflowRuleId?: string | null;
      workflowRunId?: string | null;
    },
  ) {
    const store = this.ctx.get();
    const companyId = meta?.companyId ?? store.companyId;
    if (!companyId) {
      throw new BadRequestException('companyId missing');
    }

    const createdById = meta?.userId ?? store.userId ?? null;
    const requestId = meta?.requestId ?? store.requestId ?? null;

    this.assertToMatchesChannel(dto.channel, dto.to);
    await this.assertRelationsAreAccessible(companyId, dto);

    const payloadSnapshot = {
      to: dto.to,
      subject: dto.subject ?? null,
      body: dto.body ?? null,
      templateKey: dto.templateKey ?? null,
      variables: dto.variables ?? null,
    };

    const record = await this.prisma.communicationRecord.create({
      data: {
        companyId,
        channel: dto.channel as any,
        status: 'queued' as any,
        provider: 'pending',
        payloadSnapshot,
        requestId,
        createdById,
        triggerSource: meta?.triggerSource ?? ('manual' as any),
        campaignId: meta?.campaignId ?? null,
        templateId: meta?.templateId ?? null,
        workflowRuleId: meta?.workflowRuleId ?? null,
        workflowRunId: meta?.workflowRunId ?? null,
        customerId: dto.customerId ?? null,
        contactId: dto.contactId ?? null,
        dealId: dto.dealId ?? null,
        taskId: dto.taskId ?? null,
      },
    });

    try {
      const provider = this.registry.get(dto.channel);
      const result = await provider.send({
        to: dto.to,
        subject: dto.subject,
        body: dto.body,
        templateKey: dto.templateKey,
        variables: dto.variables,
      });

      return await this.prisma.communicationRecord.update({
        where: { id: record.id },
        data: {
          provider: result.provider,
          providerMessageId: result.providerMessageId ?? null,
          providerResponse: result.raw ?? undefined,
          status: 'sent' as any,
          sentAt: new Date(),
        },
      });
    } catch (error: any) {
      await this.prisma.communicationRecord.update({
        where: { id: record.id },
        data: {
          status: 'failed' as any,
          failedAt: new Date(),
          errorMessage: String(error?.message ?? error).slice(0, 500),
        },
      });

      throw error;
    }
  }

  async attemptSend(recordId: string) {
    const record = await this.prisma.communicationRecord.findUnique({
      where: { id: recordId },
    });

    if (!record) {
      throw new Error('Record not found');
    }

    if (!['queued', 'failed'].includes(record.status)) {
      return record;
    }

    await this.prisma.communicationRecord.update({
      where: { id: record.id },
      data: { lastAttemptAt: new Date() },
    });

    try {
      const provider = this.registry.get(record.channel as any);
      const snap = record.payloadSnapshot as any;

      const result = await provider.send({
        to: snap.to,
        subject: snap.subject ?? undefined,
        body: snap.body ?? undefined,
        templateKey: snap.templateKey ?? undefined,
        variables: snap.variables ?? undefined,
      });

      return await this.prisma.communicationRecord.update({
        where: { id: record.id },
        data: {
          provider: result.provider,
          providerMessageId: result.providerMessageId ?? null,
          providerResponse: result.raw ?? undefined,
          status: 'sent' as any,
          sentAt: new Date(),
          failedAt: null,
          errorMessage: null,
          nextRetryAt: null,
        },
      });
    } catch (error: any) {
      const nextRetryAt = calcNextRetryAt(record.retryCount);

      return await this.prisma.communicationRecord.update({
        where: { id: record.id },
        data: {
          status: 'failed' as any,
          failedAt: new Date(),
          errorMessage: String(error?.message ?? error).slice(0, 500),
          retryCount: record.retryCount + 1,
          nextRetryAt,
        },
      });
    }
  }

  private assertToMatchesChannel(channel: CommunicationChannel, to: string) {
    if (channel === CommunicationChannel.sms && to.includes('@')) {
      throw new BadRequestException('SMS icin to telefon olmali.');
    }

    if (channel === CommunicationChannel.email && !to.includes('@')) {
      throw new BadRequestException('Email icin to email olmali.');
    }
  }

  private async assertRelationsAreAccessible(companyId: string, dto: SendDto) {
    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: {
          id: dto.customerId,
          companyId,
          deletedAt: null,
          ...(await this.scopeAccess.getCustomerWhere()),
        },
        select: { id: true },
      });

      if (!customer) {
        throw new BadRequestException('customerId erisilebilir degil.');
      }
    }

    if (dto.contactId) {
      const contact = await this.prisma.contact.findFirst({
        where: {
          id: dto.contactId,
          companyId,
          deletedAt: null,
          ...(await this.scopeAccess.getContactWhere()),
        },
        select: { id: true },
      });

      if (!contact) {
        throw new BadRequestException('contactId erisilebilir degil.');
      }
    }

    if (dto.dealId) {
      const deal = await this.prisma.deal.findFirst({
        where: {
          id: dto.dealId,
          companyId,
          deletedAt: null,
          ...(await this.scopeAccess.getDealWhere()),
        },
        select: { id: true },
      });

      if (!deal) {
        throw new BadRequestException('dealId erisilebilir degil.');
      }
    }

    if (dto.taskId) {
      const task = await this.prisma.task.findFirst({
        where: {
          id: dto.taskId,
          companyId,
          deletedAt: null,
          ...(await this.scopeAccess.getTaskWhere()),
        },
        select: { id: true },
      });

      if (!task) {
        throw new BadRequestException('taskId erisilebilir degil.');
      }
    }
  }

  async list(query: ListCommunicationsDto) {
    const store = this.ctx.get();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const searchTerm = query.q?.trim();
    const where = {
      companyId: store.companyId!,
      ...(await this.scopeAccess.getCommunicationWhere()),
      ...(query.channel ? { channel: query.channel as any } : {}),
      ...(query.status ? { status: query.status as any } : {}),
      ...(query.triggerSource ? { triggerSource: query.triggerSource as any } : {}),
      ...(searchTerm
        ? {
            OR: [
              {
                payloadSnapshot: {
                  path: ['to'],
                  string_contains: searchTerm,
                },
              },
              {
                payloadSnapshot: {
                  path: ['subject'],
                  string_contains: searchTerm,
                },
              },
              {
                payloadSnapshot: {
                  path: ['body'],
                  string_contains: searchTerm,
                },
              },
              {
                payloadSnapshot: {
                  path: ['templateKey'],
                  string_contains: searchTerm,
                },
              },
              {
                provider: {
                  contains: searchTerm,
                  mode: 'insensitive' as const,
                },
              },
              {
                errorMessage: {
                  contains: searchTerm,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.communicationRecord.findMany({
        where,
        orderBy: { createdAt: query.order ?? 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.communicationRecord.count({ where }),
    ]);

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }
}
