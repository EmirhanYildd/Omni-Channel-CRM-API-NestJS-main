import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CustomerSource, Prisma } from '@prisma/client';
import { RequestContextService } from '../../common/logger/request-context.service';
import { ScopeAccessService } from '../../common/rbac/scope-access.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateSegmentDto } from './dto/create-segment.dto';
import { ListSegmentsDto } from './dto/list-segments.dto';
import { UpdateSegmentDto } from './dto/update-segment.dto';

type SegmentCondition = {
  field: string;
  operator: string;
  value: unknown;
};

@Injectable()
export class SegmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
  ) {}

  async create(dto: CreateSegmentDto) {
    const companyId = this.requireCompanyId();
    const userId = this.ctx.getUserId() ?? null;
    const preview = await this.previewMembers(dto.rules, 5);

    return this.prisma.segment.create({
      data: {
        companyId,
        createdById: userId,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? null,
        rules: dto.rules as Prisma.InputJsonValue,
        lastPreviewCount: preview.count,
      },
    });
  }

  async list(query: ListSegmentsDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where = {
      companyId,
      deletedAt: null,
      ...(await this.scopeAccess.getSegmentWhere()),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { description: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.segment.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.segment.count({ where }),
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
    const segment = await this.findByIdOrThrow(id);
    const preview = await this.previewMembers(segment.rules as Record<string, unknown>, 10);

    return {
      ...segment,
      preview,
    };
  }

  async update(id: string, dto: UpdateSegmentDto) {
    await this.findByIdOrThrow(id);

    const rules = dto.rules;
    const preview = rules ? await this.previewMembers(rules, 5) : null;

    return this.prisma.segment.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        description: dto.description !== undefined ? dto.description.trim() : undefined,
        rules: dto.rules ? (dto.rules as Prisma.InputJsonValue) : undefined,
        lastPreviewCount: preview?.count ?? undefined,
      },
    });
  }

  async remove(id: string) {
    await this.findByIdOrThrow(id);

    return this.prisma.segment.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  private async previewMembers(
    rules: Record<string, unknown>,
    sampleSize: number,
  ) {
    const companyId = this.requireCompanyId();
    const where = await this.buildPeopleWhere(companyId, rules);

    const [count, sample] = await this.prisma.$transaction([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({
        where,
        select: {
          id: true,
          name: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          owner: {
            select: { id: true, fullName: true, email: true },
          },
          lastActivityAt: true,
          createdAt: true,
        },
        orderBy: [{ lastActivityAt: 'desc' }, { createdAt: 'desc' }],
        take: sampleSize,
      }),
    ]);

    return { count, sample };
  }

  private async buildPeopleWhere(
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
      const clause = this.mapCondition(condition);
      if (clause) {
        andConditions.push(clause);
      }
    }

    return {
      AND: andConditions,
    };
  }

  private mapCondition(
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
      throw new BadRequestException('Segment kuralinda gecersiz tarih kullanildi.');
    }

    if (operator === 'after') {
      return { [field]: { gt: date } };
    }

    if (operator === 'before') {
      return { [field]: { lt: date } };
    }

    return { [field]: { equals: date } };
  }

  private async findByIdOrThrow(id: string) {
    const companyId = this.requireCompanyId();
    const segment = await this.prisma.segment.findFirst({
      where: {
        id,
        companyId,
        deletedAt: null,
        ...(await this.scopeAccess.getSegmentWhere()),
      },
    });

    if (!segment) {
      throw new NotFoundException('Segment bulunamadi.');
    }

    return segment;
  }

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company context bulunamadi.');
    }

    return companyId;
  }
}
