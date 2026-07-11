import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestContextService } from '../../common/logger/request-context.service';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';
import { ListTagsDto } from './dto/list-tags.dto';

@Injectable()
export class TagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
  ) {}

  async create(dto: CreateTagDto) {
    const companyId = this.requireCompanyId();

    return this.prisma.tag.create({
      data: {
        companyId,
        name: dto.name.trim(),
        color: dto.color?.trim() ?? null,
      },
    });
  }

  async list(query: ListTagsDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where = {
      companyId,
      deletedAt: null,
      ...(q
        ? { name: { contains: q, mode: 'insensitive' as const } }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.tag.findMany({
        where,
        orderBy: { name: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.tag.count({ where }),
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
    const companyId = this.requireCompanyId();
    const tag = await this.prisma.tag.findFirst({
      where: {
        id,
        companyId,
        deletedAt: null,
      },
    });

    if (!tag) {
      throw new NotFoundException('Tag bulunamadi.');
    }

    return tag;
  }

  async update(id: string, dto: UpdateTagDto) {
    await this.getById(id);

    return this.prisma.tag.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        color: dto.color !== undefined ? dto.color.trim() : undefined,
      },
    });
  }

  async remove(id: string) {
    await this.getById(id);

    return this.prisma.tag.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
    });
  }

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();

    if (!companyId) {
      throw new BadRequestException('Company context bulunamadi.');
    }

    return companyId;
  }
}
