import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CustomerSource, CustomerType, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from 'src/common/audit/audit.service';
import { EventBus } from 'src/common/events/event-bus.service';
import { RequestContextService } from 'src/common/logger/request-context.service';
import { ScopeAccessService } from 'src/common/rbac/scope-access.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { WorkflowEventKey } from 'src/workflows/dto/create-workflow-rule.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { ListCustomersQueryDto } from './dto/list-customers.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
    private readonly audit: AuditService,
    private readonly bus: EventBus,
  ) {}

  async create(dto: CreateCustomerDto) {
    const store = this.ctx.get();
    const companyId = this.ctx.getCompanyId();
    const userId = this.ctx.getUserId();

    if (!companyId) {
      throw new BadRequestException('Company cozulemedi.');
    }

    if (!userId) {
      throw new BadRequestException('User cozulemedi.');
    }

    if (dto.email) {
      const exists = await this.prisma.customer.findFirst({
        where: {
          companyId,
          email: dto.email,
          deletedAt: null,
        },
        select: { id: true },
      });

      if (exists) {
        throw new BadRequestException('Bu email ile musteri zaten var.');
      }
    }

    const created = await this.prisma.customer.create({
      data: {
        companyId,
        ownerId: userId,
        type: CustomerType.company,
        name: dto.name,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        source: dto.source ?? CustomerSource.manual,
      },
    });

    await this.bus.publish(WorkflowEventKey.customer_created, {
      eventId: randomUUID(),
      occurredAt: new Date(),
      companyId: store.companyId!,
      actorUserId: store.userId ?? null,
      requestId: store.requestId ?? null,
      customerId: created.id,
    });

    await this.audit.log({
      action: 'customer:create',
      entity: 'Customer',
      entityId: created.id,
      metadata: { name: created.name, type: created.type ?? null },
    });

    return created;
  }

  async list(query: ListCustomersQueryDto) {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company cozulemedi.');
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where: Prisma.CustomerWhereInput = {
      companyId,
      type: CustomerType.company,
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(await this.scopeAccess.getCustomerWhere()),
    };

    const orderBy =
      query.sortBy === 'name'
        ? { name: query.order ?? 'desc' }
        : { createdAt: query.order ?? 'desc' };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.customer.count({ where }),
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
    return this.findCustomerOrThrow(id);
  }

  async update(id: string, dto: UpdateCustomerDto) {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company cozulemedi.');
    }

    await this.findCustomerOrThrow(id);

    if (dto.email) {
      const clash = await this.prisma.customer.findFirst({
        where: {
          companyId,
          email: dto.email,
          deletedAt: null,
          NOT: { id },
        },
        select: { id: true },
      });

      if (clash) {
        throw new BadRequestException('Bu email baska bir musteride var.');
      }
    }

    const data = {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.email !== undefined ? { email: dto.email } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.source !== undefined ? { source: dto.source } : {}),
    };

    const updated = await this.prisma.customer.update({ where: { id }, data });

    await this.audit.log({
      action: 'customer:update',
      entity: 'Customer',
      entityId: id,
      metadata: { changedFields: Object.keys(data) },
    });

    return updated;
  }

  async softDelete(id: string) {
    await this.findCustomerOrThrow(id);

    const updated = await this.prisma.customer.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await this.audit.log({
      action: 'customer:delete',
      entity: 'Customer',
      entityId: id,
    });

    return updated;
  }

  private async findCustomerOrThrow(id: string) {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company cozulemedi.');
    }

    const customer = await this.prisma.customer.findFirst({
      where: {
        id,
        companyId,
        type: CustomerType.company,
        deletedAt: null,
        ...(await this.scopeAccess.getCustomerWhere()),
      },
    });

    if (!customer) {
      throw new NotFoundException('Customer bulunamadi.');
    }

    return customer;
  }
}
