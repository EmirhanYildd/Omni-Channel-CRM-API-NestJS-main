import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NoteEntityType, NoteType } from '@prisma/client';
import { RequestContextService } from '../../common/logger/request-context.service';
import { ScopeAccessService } from '../../common/rbac/scope-access.service';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateNoteDto } from './dto/create-note.dto';
import { ListNotesDto } from './dto/list-notes.dto';

@Injectable()
export class NotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
  ) {}

  async create(dto: CreateNoteDto) {
    const companyId = this.requireCompanyId();
    const userId = this.requireUserId();

    await this.assertEntityAccessible(companyId, dto.entityType, dto.entityId);

    return this.prisma.note.create({
      data: {
        companyId,
        createdById: userId,
        entityType: dto.entityType,
        entityId: dto.entityId,
        type: dto.type ?? NoteType.note,
        title: dto.title?.trim() ?? null,
        content: dto.content.trim(),
        activityAt: dto.activityAt ? new Date(dto.activityAt) : new Date(),
      },
    });
  }

  async list(query: ListNotesDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    await this.assertEntityAccessible(companyId, query.entityType, query.entityId);

    const where = {
      companyId,
      entityType: query.entityType,
      entityId: query.entityId,
      deletedAt: null,
      ...(query.type ? { type: query.type } : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.note.findMany({
        where,
        include: {
          createdBy: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
        orderBy: [{ activityAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.note.count({ where }),
    ]);

    return {
      items,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  private async assertEntityAccessible(
    companyId: string,
    entityType: NoteEntityType,
    entityId: string,
  ) {
    if (entityType === NoteEntityType.customer) {
      const customer = await this.prisma.customer.findFirst({
        where: {
          id: entityId,
          companyId,
          deletedAt: null,
          ...(await this.scopeAccess.getCustomerWhere()),
        },
        select: { id: true },
      });

      if (!customer) {
        throw new NotFoundException('Customer bulunamadi.');
      }

      return;
    }

    if (entityType === NoteEntityType.deal) {
      const deal = await this.prisma.deal.findFirst({
        where: {
          id: entityId,
          companyId,
          deletedAt: null,
          ...(await this.scopeAccess.getDealWhere()),
        },
        select: { id: true },
      });

      if (!deal) {
        throw new NotFoundException('Deal bulunamadi.');
      }

      return;
    }

    const task = await this.prisma.task.findFirst({
      where: {
        id: entityId,
        companyId,
        deletedAt: null,
        ...(await this.scopeAccess.getTaskWhere()),
      },
      select: { id: true },
    });

    if (!task) {
      throw new NotFoundException('Task bulunamadi.');
    }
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
