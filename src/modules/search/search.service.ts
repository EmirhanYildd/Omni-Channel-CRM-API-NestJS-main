import { BadRequestException, Injectable } from '@nestjs/common';
import { RequestContextService } from 'src/common/logger/request-context.service';
import { ScopeAccessService } from 'src/common/rbac/scope-access.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { SearchQueryDto } from './dto/search-query.dto';

type SearchType = 'customers' | 'deals' | 'contacts';

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly scopeAccess: ScopeAccessService,
  ) {}

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Tenant cozulemedi.');
    }

    return companyId;
  }

  private parseTypes(raw?: string): SearchType[] {
    const all: SearchType[] = ['customers', 'deals', 'contacts'];
    if (!raw) {
      return all;
    }

    const parts = raw
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean) as SearchType[];

    const invalid = parts.filter((part) => !all.includes(part));
    if (invalid.length) {
      throw new BadRequestException(`Gecersiz types: ${invalid.join(', ')}`);
    }

    return Array.from(new Set(parts));
  }

  async searchAll(query: SearchQueryDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const q = query.q.trim();

    if (!q) {
      throw new BadRequestException('q zorunludur.');
    }

    const types = this.parseTypes(query.types);
    const result: Record<string, unknown> = {};

    if (types.includes('customers')) {
      const where = {
        companyId,
        deletedAt: null,
        ...(await this.scopeAccess.getCustomerWhere()),
        OR: [
          { name: { contains: q, mode: 'insensitive' as const } },
          { email: { contains: q, mode: 'insensitive' as const } },
          { phone: { contains: q, mode: 'insensitive' as const } },
          { taxNumber: { contains: q, mode: 'insensitive' as const } },
        ],
      };

      const [items, total] = await this.prisma.$transaction([
        this.prisma.customer.findMany({
          where,
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            type: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.customer.count({ where }),
      ]);

      result.customers = {
        items,
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    }

    if (types.includes('deals')) {
      const where = {
        companyId,
        deletedAt: null,
        ...(await this.scopeAccess.getDealWhere()),
        OR: [
          { title: { contains: q, mode: 'insensitive' as const } },
          { currency: { contains: q, mode: 'insensitive' as const } },
        ],
      };

      const [items, total] = await this.prisma.$transaction([
        this.prisma.deal.findMany({
          where,
          select: {
            id: true,
            title: true,
            stage: true,
            value: true,
            currency: true,
            createdAt: true,
            customerId: true,
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.deal.count({ where }),
      ]);

      result.deals = {
        items,
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    }

    if (types.includes('contacts')) {
      const where = {
        companyId,
        deletedAt: null,
        ...(await this.scopeAccess.getContactWhere()),
        OR: [
          { firstName: { contains: q, mode: 'insensitive' as const } },
          { lastName: { contains: q, mode: 'insensitive' as const } },
          { email: { contains: q, mode: 'insensitive' as const } },
          { phone: { contains: q, mode: 'insensitive' as const } },
          { title: { contains: q, mode: 'insensitive' as const } },
        ],
      };

      const [items, total] = await this.prisma.$transaction([
        this.prisma.contact.findMany({
          where,
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            customerId: true,
            isPrimary: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        this.prisma.contact.count({ where }),
      ]);

      result.contacts = {
        items,
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    }

    return result;
  }
}
