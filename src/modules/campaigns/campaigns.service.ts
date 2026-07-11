import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CampaignAudienceType,
  CampaignStatus,
  CommunicationChannel,
  CustomerSource,
  Prisma,
} from '@prisma/client';
import { MessageService } from '../../communications/message.service';
import { RequestContextService } from '../../common/logger/request-context.service';
import { ScopeAccessService } from '../../common/rbac/scope-access.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { ListCampaignsDto } from './dto/list-campaigns.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';

type SegmentCondition = {
  field: string;
  operator: string;
  value: unknown;
};

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
    private readonly messageService: MessageService,
  ) {}

  async create(dto: CreateCampaignDto) {
    const companyId = this.requireCompanyId();
    const userId = this.ctx.getUserId() ?? null;

    await this.validateAudience(companyId, dto.audienceType, dto.segmentId, dto.customerIds);
    const template = dto.templateId
      ? await this.ensureTemplate(companyId, dto.templateId)
      : null;

    return this.prisma.campaign.create({
      data: {
        companyId,
        createdById: userId,
        name: dto.name.trim(),
        channel: dto.channel,
        audienceType: dto.audienceType,
        segmentId: dto.segmentId ?? null,
        manualAudience: dto.customerIds ? { customerIds: dto.customerIds } : undefined,
        templateId: template?.id ?? null,
        subject: dto.subject?.trim() ?? template?.subject ?? null,
        body: dto.body?.trim() ?? template?.body ?? '',
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
      },
    });
  }

  async list(query: ListCampaignsDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where = {
      companyId,
      deletedAt: null,
      ...(await this.scopeAccess.getCampaignWhere()),
      ...(query.status ? { status: query.status } : {}),
      ...(query.channel ? { channel: query.channel } : {}),
      ...(q ? { name: { contains: q, mode: 'insensitive' as const } } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.campaign.findMany({
        where,
        include: {
          segment: { select: { id: true, name: true } },
          template: { select: { id: true, name: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.campaign.count({ where }),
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
    const campaign = await this.findByIdOrThrow(id);

    const [communicationRecords, totalRecords] = await this.prisma.$transaction([
      this.prisma.communicationRecord.findMany({
        where: {
          campaignId: id,
          deletedAt: null,
          ...(await this.scopeAccess.getCommunicationWhere()),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.communicationRecord.count({
        where: {
          campaignId: id,
          deletedAt: null,
          ...(await this.scopeAccess.getCommunicationWhere()),
        },
      }),
    ]);

    return {
      ...campaign,
      communicationRecords,
      communicationTotal: totalRecords,
    };
  }

  async update(id: string, dto: UpdateCampaignDto) {
    const campaign = await this.findByIdOrThrow(id);

    if (campaign.status === CampaignStatus.sending) {
      throw new BadRequestException('Sending durumundaki campaign guncellenemez.');
    }

    await this.validateAudience(
      campaign.companyId,
      dto.audienceType ?? campaign.audienceType,
      dto.segmentId ?? campaign.segmentId ?? undefined,
      dto.customerIds ??
        ((campaign.manualAudience as { customerIds?: string[] } | null)?.customerIds ?? []),
    );

    if (dto.templateId) {
      await this.ensureTemplate(campaign.companyId, dto.templateId);
    }

    return this.prisma.campaign.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        channel: dto.channel ?? undefined,
        audienceType: dto.audienceType ?? undefined,
        segmentId: dto.segmentId ?? undefined,
        manualAudience: dto.customerIds ? { customerIds: dto.customerIds } : undefined,
        templateId: dto.templateId ?? undefined,
        subject: dto.subject !== undefined ? dto.subject.trim() : undefined,
        body: dto.body !== undefined ? dto.body.trim() : undefined,
        scheduledAt:
          dto.scheduledAt !== undefined ? new Date(dto.scheduledAt) : undefined,
      },
    });
  }

  async launch(id: string) {
    const companyId = this.requireCompanyId();
    return this.launchInternal(id, {
      companyId,
      userId: this.ctx.getUserId() ?? null,
      requestId: this.ctx.getRequestId() ?? null,
    });
  }

  private async launchInternal(
    id: string,
    meta: {
      companyId: string;
      userId: string | null;
      requestId: string | null;
    },
  ) {
    const campaign = await this.findByIdOrThrow(id, meta.companyId);

    if (
      campaign.status !== CampaignStatus.draft &&
      campaign.status !== CampaignStatus.scheduled
    ) {
      throw new BadRequestException('Campaign bu durumda launch edilemez.');
    }

    if (campaign.scheduledAt && campaign.scheduledAt.getTime() > Date.now()) {
      await this.prisma.campaign.update({
        where: { id },
        data: {
          status: CampaignStatus.scheduled,
        },
      });

      return this.getById(id);
    }

    const recipients = await this.resolveAudienceCustomers(campaign);
    const { subject, body, templateId } = await this.resolveContent(campaign);

    if (!body?.trim()) {
      throw new BadRequestException('Campaign body bos olamaz.');
    }

    await this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.sending,
        launchedAt: campaign.launchedAt ?? new Date(),
        lastError: null,
      },
    });

    let sentCount = 0;
    let failedCount = 0;
    const errors: string[] = [];

    for (const customer of recipients) {
      const to =
        campaign.channel === CommunicationChannel.email
          ? customer.email
          : campaign.channel === CommunicationChannel.sms
            ? customer.phone
            : null;

      if (!to) {
        failedCount += 1;
        errors.push(`Recipient ${customer.id} has no valid ${campaign.channel} address.`);
        continue;
      }

      try {
        await this.messageService.sendManual(
          {
            channel: campaign.channel as any,
            to,
            subject: subject ?? undefined,
            body,
            customerId: customer.id,
          },
          {
            companyId: meta.companyId,
            userId: meta.userId,
            requestId: meta.requestId,
            triggerSource: 'campaign',
            campaignId: campaign.id,
            templateId: templateId ?? null,
          },
        );
        sentCount += 1;
      } catch (error) {
        failedCount += 1;
        errors.push(error instanceof Error ? error.message : 'Campaign send failed.');
      }
    }

    await this.prisma.campaign.update({
      where: { id },
      data: {
        status: sentCount > 0 ? CampaignStatus.done : CampaignStatus.failed,
        sentCount,
        failedCount,
        lastError: errors[0] ?? null,
        completedAt: new Date(),
      },
    });

    return this.getById(id);
  }

  async cancel(id: string) {
    const campaign = await this.findByIdOrThrow(id);

    if (
      campaign.status !== CampaignStatus.draft &&
      campaign.status !== CampaignStatus.scheduled
    ) {
      throw new BadRequestException(
        'Sadece draft veya scheduled campaign iptal edilebilir.',
      );
    }

    return this.prisma.campaign.update({
      where: { id },
      data: {
        status: CampaignStatus.canceled,
        canceledAt: new Date(),
      },
    });
  }

  async remove(id: string) {
    await this.findByIdOrThrow(id);

    return this.prisma.campaign.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  async launchDueScheduledCampaigns() {
    const dueCampaigns = await this.prisma.campaign.findMany({
      where: {
        status: CampaignStatus.scheduled,
        scheduledAt: {
          lte: new Date(),
        },
        deletedAt: null,
      },
      select: { id: true, companyId: true },
    });

    for (const campaign of dueCampaigns) {
      try {
        await this.launchInternal(campaign.id, {
          companyId: campaign.companyId,
          userId: null,
          requestId: null,
        });
      } catch (error) {
        await this.prisma.campaign.update({
          where: { id: campaign.id },
          data: {
            status: CampaignStatus.failed,
            lastError:
              error instanceof Error ? error.message : 'Scheduled campaign failed.',
          },
        });
      }
    }
  }

  private async resolveAudienceCustomers(
    campaign: Prisma.CampaignGetPayload<{
      include: { segment: true; template: true };
    }>,
  ) {
    const companyId = campaign.companyId;

    if (campaign.audienceType === CampaignAudienceType.manual) {
      const manualAudience = (campaign.manualAudience as { customerIds?: string[] } | null) ?? {};
      const customerIds = manualAudience.customerIds ?? [];

      return this.prisma.customer.findMany({
        where: {
          companyId,
          id: { in: customerIds },
          deletedAt: null,
          ...(await this.scopeAccess.getCustomerWhere()),
        },
        select: {
          id: true,
          email: true,
          phone: true,
        },
      });
    }

    const segment = campaign.segment;
    if (!segment) {
      throw new BadRequestException('Segment audience icin segment secilmelidir.');
    }

    const where = await this.buildSegmentAudienceWhere(
      companyId,
      segment.rules as Record<string, unknown>,
    );

    return this.prisma.customer.findMany({
      where,
      select: {
        id: true,
        email: true,
        phone: true,
      },
    });
  }

  private async resolveContent(
    campaign: Prisma.CampaignGetPayload<{
      include: { segment: true; template: true };
    }>,
  ) {
    const template =
      campaign.templateId && !campaign.template
        ? await this.ensureTemplate(campaign.companyId, campaign.templateId)
        : campaign.template;

    return {
      subject: campaign.subject ?? template?.subject ?? null,
      body: campaign.body || template?.body || '',
      templateId: template?.id ?? null,
    };
  }

  private async buildSegmentAudienceWhere(
    companyId: string,
    rules: Record<string, unknown>,
  ): Promise<Prisma.CustomerWhereInput> {
    const conditions = Array.isArray(rules.conditions)
      ? (rules.conditions as SegmentCondition[])
      : [];

    const andConditions: Prisma.CustomerWhereInput[] = [
      {
        companyId,
        type: 'person',
        deletedAt: null,
        status: 'active',
      },
      await this.scopeAccess.getCustomerWhere(),
    ];

    for (const condition of conditions) {
      const clause = this.mapSegmentCondition(condition);
      if (clause) {
        andConditions.push(clause);
      }
    }

    return { AND: andConditions };
  }

  private mapSegmentCondition(
    condition: SegmentCondition,
  ): Prisma.CustomerWhereInput | null {
    const value = condition.value;

    switch (condition.field) {
      case 'status':
        return typeof value === 'string' ? { status: value as any } : null;
      case 'ownerId':
        return typeof value === 'string' ? { ownerId: value } : null;
      case 'source':
        return typeof value === 'string'
          ? this.mapSourceOperator(condition.operator, value)
          : null;
      case 'email':
        return typeof value === 'string'
          ? this.mapStringOperator('email', condition.operator, value)
          : null;
      case 'phone':
        return typeof value === 'string'
          ? this.mapStringOperator('phone', condition.operator, value)
          : null;
      case 'createdAt':
        return typeof value === 'string'
          ? this.mapDateOperator('createdAt', condition.operator, value)
          : null;
      case 'lastActivityAt':
        return typeof value === 'string'
          ? this.mapDateOperator('lastActivityAt', condition.operator, value)
          : null;
      case 'tagId':
        return typeof value === 'string'
          ? {
              tags: {
                some: { tagId: value },
              },
            }
          : null;
      default:
        return null;
    }
  }

  private mapSourceOperator(
    _operator: string,
    value: string,
  ): Prisma.CustomerWhereInput | null {
    const source = this.normalizeCustomerSource(value);
    return source ? { source } : null;
  }

  private mapStringOperator(
    field: 'email' | 'phone',
    operator: string,
    value: string,
  ): Prisma.CustomerWhereInput {
    if (operator === 'contains') {
      return { [field]: { contains: value, mode: 'insensitive' } };
    }

    return { [field]: value };
  }

  private normalizeCustomerSource(value: string): CustomerSource | null {
    const normalized = value.trim().toLowerCase() as CustomerSource;
    return Object.values(CustomerSource).includes(normalized) ? normalized : null;
  }

  private mapDateOperator(
    field: 'createdAt' | 'lastActivityAt',
    operator: string,
    value: string,
  ): Prisma.CustomerWhereInput {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Campaign audience kurali gecersiz tarih iceriyor.');
    }

    if (operator === 'after') {
      return { [field]: { gt: date } };
    }

    if (operator === 'before') {
      return { [field]: { lt: date } };
    }

    return { [field]: { equals: date } };
  }

  private async validateAudience(
    companyId: string,
    audienceType: CampaignAudienceType,
    segmentId?: string,
    customerIds?: string[],
  ) {
    if (audienceType === CampaignAudienceType.segment) {
      if (!segmentId) {
        throw new BadRequestException('Segment audience icin segmentId zorunludur.');
      }

      await this.prisma.segment.findFirstOrThrow({
        where: {
          id: segmentId,
          companyId,
          deletedAt: null,
          ...(await this.scopeAccess.getSegmentWhere()),
        },
      });

      return;
    }

    if (!customerIds?.length) {
      throw new BadRequestException('Manual audience icin en az bir customer secilmelidir.');
    }

    const total = await this.prisma.customer.count({
      where: {
        companyId,
        id: { in: customerIds },
        deletedAt: null,
        ...(await this.scopeAccess.getCustomerWhere()),
      },
    });

    if (total !== new Set(customerIds).size) {
      throw new BadRequestException(
        'Campaign audience icindeki customer secimlerinden biri gecersiz.',
      );
    }
  }

  private async ensureTemplate(companyId: string, templateId: string) {
    const template = await this.prisma.communicationTemplate.findFirst({
      where: {
        id: templateId,
        companyId,
        deletedAt: null,
        isActive: true,
      },
    });

    if (!template) {
      throw new NotFoundException('Template bulunamadi.');
    }

    return template;
  }

  private async findByIdOrThrow(id: string, companyId = this.requireCompanyId()) {
    const campaign = await this.prisma.campaign.findFirst({
      where: {
        id,
        companyId,
        deletedAt: null,
        ...(await this.scopeAccess.getCampaignWhere()),
      },
      include: {
        segment: true,
        template: true,
      },
    });

    if (!campaign) {
      throw new NotFoundException('Campaign bulunamadi.');
    }

    return campaign;
  }

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company context bulunamadi.');
    }

    return companyId;
  }
}
