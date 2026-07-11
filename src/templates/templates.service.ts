import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { RequestContextService } from 'src/common/logger/request-context.service';
import { CreateTemplateDto } from './dto/create-template.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { slugify } from 'src/common/utils/slug.util';
import { PaginationDto } from 'src/common/dto/pagination.dto';

@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
  ) {}

  async create(dto: CreateTemplateDto) {
    const { companyId } = this.ctx.get();
    return await this.prisma.communicationTemplate.create({
      data: {
        companyId: companyId!,
        channel: dto.channel as any,
        name: dto.name.trim(),
        key: dto.key?.trim() || slugify(dto.name),
        subject: dto.subject ?? null,
        body: dto.body,
        variablesSchema: dto.variablesSchema ?? undefined,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async list(query: PaginationDto) {
    const { companyId } = this.ctx.get();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const where = { companyId: companyId!, deletedAt: null };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.communicationTemplate.findMany({
        where,
        orderBy: { createdAt: query.order ?? 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.communicationTemplate.count({ where }),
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
    const { companyId } = this.ctx.get();
    const t = await this.prisma.communicationTemplate.findFirst({
      where: { id, companyId: companyId!, deletedAt: null },
    });
    if (!t) throw new NotFoundException('Template not found');
    return t;
  }

  async update(id: string, dto: UpdateTemplateDto) {
    await this.getById(id);
    const { companyId } = this.ctx.get();

    return this.prisma.communicationTemplate.update({
      where: { id },
      data: {
        channel: dto.channel ? (dto.channel as any) : undefined,
        name: dto.name?.trim(),
        key: dto.key ?? undefined,
        subject: dto.subject ?? undefined,
        body: dto.body ?? undefined,
        variablesSchema: dto.variablesSchema ?? undefined,
        isActive: dto.isActive ?? undefined,
      },
    });
  }

  async softDelete(id: string) {
    await this.getById(id);
    return this.prisma.communicationTemplate.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
  }

  async getByKey(channel: string, key: string) {
    const { companyId } = this.ctx.get();
    const t = await this.prisma.communicationTemplate.findFirst({
      where: {
        companyId: companyId!,
        channel: channel as any,
        key,
        deletedAt: null,
        isActive: true,
      },
    });
    if (!t) throw new NotFoundException('Template not found');
    return t;
  }
}
