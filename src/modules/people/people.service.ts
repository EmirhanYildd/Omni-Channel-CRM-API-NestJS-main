import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CustomerSource,
  CustomerStatus,
  NoteEntityType,
  NoteType,
  Prisma,
} from '@prisma/client';
import { RequestContextService } from '../../common/logger/request-context.service';
import { ScopeAccessService } from '../../common/rbac/scope-access.service';
import { buildFullName } from '../../common/security/password-policy';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePersonDto } from './dto/create-person.dto';
import { ListPeopleDto } from './dto/list-people.dto';
import { UpdatePersonDto } from './dto/update-person.dto';

@Injectable()
export class PeopleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
  ) {}

  async create(dto: CreatePersonDto) {
    const companyId = this.requireCompanyId();
    const userId = this.requireUserId();
    const ownerId = dto.ownerId ?? userId;

    await this.scopeAccess.assertCurrentUserScope(
      'customer',
      ownerId,
      'Own scope kullanicisi kisiyi baska bir owner ile olusturamaz.',
    );
    await this.assertUserInCompany(companyId, ownerId);
    await this.assertTagIds(companyId, dto.tagIds ?? []);

    const fullName = buildFullName(dto.firstName, dto.lastName);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.customer.create({
        data: {
          companyId,
          ownerId,
          type: 'person',
          status: CustomerStatus.active,
          name: fullName,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName?.trim() ?? null,
          email: dto.email?.trim().toLowerCase() ?? null,
          phone: dto.phone?.trim() ?? null,
          source: dto.source ?? CustomerSource.manual,
          lastActivityAt: new Date(),
        },
        include: this.personInclude(),
      });

      if (dto.tagIds?.length) {
        await tx.customerTag.createMany({
          data: dto.tagIds.map((tagId) => ({
            customerId: created.id,
            tagId,
          })),
          skipDuplicates: true,
        });
      }

      if (dto.initialNote?.trim()) {
        await tx.note.create({
          data: {
            companyId,
            createdById: userId,
            entityType: NoteEntityType.customer,
            entityId: created.id,
            type: NoteType.note,
            content: dto.initialNote.trim(),
            activityAt: new Date(),
          },
        });
      }

      const person = await tx.customer.findUnique({
        where: { id: created.id },
        include: this.personInclude(),
      });

      return this.serializePerson(person!);
    });
  }

  async list(query: ListPeopleDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where: Prisma.CustomerWhereInput = {
      companyId,
      type: 'person',
      ...(query.status
        ? {
            status: query.status,
            ...(query.status === CustomerStatus.archived
              ? {}
              : { deletedAt: null }),
          }
        : { deletedAt: null }),
      ...(query.ownerId ? { ownerId: query.ownerId } : {}),
      ...(query.tagId
        ? {
            tags: {
              some: {
                tagId: query.tagId,
              },
            },
          }
        : {}),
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

    const [items, total] = await this.prisma.$transaction([
      this.prisma.customer.findMany({
        where,
        include: this.personInclude(),
        orderBy: [{ lastActivityAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.customer.count({ where }),
    ]);

    return {
      items: items.map((person) => this.serializePerson(person)),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getById(id: string) {
    const person = await this.findPersonOrThrow(id);
    return this.serializePerson(person);
  }

  async update(id: string, dto: UpdatePersonDto) {
    const companyId = this.requireCompanyId();
    const existing = await this.findPersonOrThrow(id);

    if (dto.ownerId) {
      await this.scopeAccess.assertCurrentUserScope(
        'customer',
        dto.ownerId,
        'Own scope kullanicisi kisiyi baska bir ownera devredemez.',
      );
      await this.assertUserInCompany(companyId, dto.ownerId);
    }

    if (dto.tagIds) {
      await this.assertTagIds(companyId, dto.tagIds);
    }

    const firstName = dto.firstName?.trim() ?? existing.firstName ?? '';
    const lastName = dto.lastName?.trim() ?? existing.lastName ?? null;
    const fullName = buildFullName(firstName, lastName);

    return this.prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id },
        data: {
          name: fullName || existing.name,
          firstName:
            dto.firstName !== undefined ? firstName : existing.firstName,
          lastName: dto.lastName !== undefined ? lastName : existing.lastName,
          email:
            dto.email !== undefined
              ? (dto.email?.trim().toLowerCase() ?? null)
              : existing.email,
          phone:
            dto.phone !== undefined
              ? (dto.phone?.trim() ?? null)
              : existing.phone,
          ownerId: dto.ownerId ?? existing.ownerId,
          source:
            dto.source !== undefined
              ? dto.source
              : existing.source,
          status: dto.status ?? existing.status,
          deletedAt:
            dto.status === CustomerStatus.archived
              ? (existing.deletedAt ?? new Date())
              : dto.status === CustomerStatus.active
                ? null
                : existing.deletedAt,
        },
      });

      if (dto.tagIds) {
        await tx.customerTag.deleteMany({
          where: { customerId: id },
        });

        if (dto.tagIds.length) {
          await tx.customerTag.createMany({
            data: dto.tagIds.map((tagId) => ({
              customerId: id,
              tagId,
            })),
            skipDuplicates: true,
          });
        }
      }

      const person = await tx.customer.findUnique({
        where: { id },
        include: this.personInclude(),
      });

      return this.serializePerson(person!);
    });
  }

  async archive(id: string) {
    await this.findPersonOrThrow(id);

    return this.prisma.customer.update({
      where: { id },
      data: {
        status: CustomerStatus.archived,
        deletedAt: new Date(),
      },
    });
  }

  private async findPersonOrThrow(id: string) {
    const companyId = this.requireCompanyId();
    const person = await this.prisma.customer.findFirst({
      where: {
        id,
        companyId,
        type: 'person',
        ...(await this.scopeAccess.getCustomerWhere()),
      },
      include: this.personInclude(),
    });

    if (!person) {
      throw new NotFoundException('Person bulunamadi.');
    }

    return person;
  }

  private async assertUserInCompany(companyId: string, userId: string) {
    const membership = await this.prisma.userCompany.findFirst({
      where: {
        companyId,
        userId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!membership) {
      throw new BadRequestException('Owner ayni workspace icinde olmalidir.');
    }
  }

  private async assertTagIds(companyId: string, tagIds: string[]) {
    if (!tagIds.length) {
      return;
    }

    const total = await this.prisma.tag.count({
      where: {
        companyId,
        id: { in: tagIds },
        deletedAt: null,
      },
    });

    if (total !== new Set(tagIds).size) {
      throw new BadRequestException('Tag secimlerinden biri gecersiz.');
    }
  }

  private personInclude() {
    return {
      owner: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
      tags: {
        include: {
          tag: true,
        },
      },
      contacts: {
        where: { deletedAt: null },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
      },
    } satisfies Prisma.CustomerInclude;
  }

  private serializePerson(
    person: Prisma.CustomerGetPayload<{
      include: ReturnType<PeopleService['personInclude']>;
    }>,
  ) {
    return {
      id: person.id,
      name: person.name,
      firstName: person.firstName,
      lastName: person.lastName,
      email: person.email,
      phone: person.phone,
      status: person.status,
      source: person.source,
      owner: person.owner,
      tags: person.tags.map((assignment) => assignment.tag),
      contacts: person.contacts,
      lastActivityAt: person.lastActivityAt,
      createdAt: person.createdAt,
      updatedAt: person.updatedAt,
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
