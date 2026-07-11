import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestContextService } from '../../common/logger/request-context.service';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
  ) {}

  async getWorkspace() {
    const companyId = this.requireCompanyId();

    const [company, membersCount, templatesCount, campaignsCount] =
      await this.prisma.$transaction([
        this.prisma.company.findUnique({
          where: { id: companyId },
          select: {
            id: true,
            name: true,
            slug: true,
            phone: true,
            industry: true,
            createdAt: true,
            onboardingCompletedAt: true,
            isActive: true,
          },
        }),
        this.prisma.userCompany.count({
          where: {
            companyId,
            isActive: true,
          },
        }),
        this.prisma.communicationTemplate.count({
          where: {
            companyId,
            deletedAt: null,
          },
        }),
        this.prisma.campaign.count({
          where: {
            companyId,
            deletedAt: null,
          },
        }),
      ]);

    if (!company) {
      throw new NotFoundException('Workspace bulunamadi.');
    }

    return {
      company,
      metrics: {
        membersCount,
        templatesCount,
        campaignsCount,
      },
      communications: {
        mode: process.env.COMMUNICATIONS_MODE ?? 'demo',
        allowFakeFallback:
          process.env.COMMUNICATIONS_ALLOW_FAKE_FALLBACK === 'true',
      },
    };
  }

  async updateWorkspace(dto: UpdateWorkspaceDto) {
    const companyId = this.requireCompanyId();

    const existing = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Workspace bulunamadi.');
    }

    const updated = await this.prisma.company.update({
      where: { id: companyId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() || null } : {}),
        ...(dto.industry !== undefined
          ? { industry: dto.industry.trim() || null }
          : {}),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        phone: true,
        industry: true,
        createdAt: true,
        onboardingCompletedAt: true,
        isActive: true,
      },
    });

    return updated;
  }

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company context bulunamadi.');
    }

    return companyId;
  }
}
