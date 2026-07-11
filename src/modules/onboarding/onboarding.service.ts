import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MembershipRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestContextService } from '../../common/logger/request-context.service';
import { RbacProvisioningService } from '../../common/rbac/rbac-provisioning.service';
import {
  assertStrongPassword,
  buildFullName,
} from '../../common/security/password-policy';
import { slugify } from '../../common/utils/slug.util';
import { CreateCompanyDto } from './dto/create-company.dto';
import { TeamSetupDto, TeamSetupUserDto } from './dto/team-setup.dto';
import { generatePlainToken } from '../../common/security/token.util';
import { AuthService } from '../auth/auth.service';

@Injectable()
export class OnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly rbacProvisioning: RbacProvisioningService,
    private readonly authService: AuthService,
  ) {}

  async createCompany(userId: string, dto: CreateCompanyDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          where: {
            isActive: true,
          },
          select: { id: true },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('Kullanici bulunamadi.');
    }

    if (user.memberships.length > 0) {
      throw new ConflictException(
        'Kullanici zaten bir workspace ile iliskilendirilmis.',
      );
    }

    const slug = await this.createUniqueSlug(dto.name);

    const result = await this.prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: {
          name: dto.name.trim(),
          slug,
          phone: dto.phone?.trim() ?? null,
          industry: dto.industry?.trim() ?? null,
        },
      });

      await tx.userCompany.create({
        data: {
          userId,
          companyId: company.id,
          role: MembershipRole.owner,
          isActive: true,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: {
          activeCompanyId: company.id,
        },
      });

      const createdRoles = await this.rbacProvisioning.provisionCompanyDefaults(
        tx,
        company.id,
        userId,
      );

      return {
        company,
        createdRoles,
      };
    });

    const switchResult = await this.authService.switchCompany(
      userId,
      result.company.id,
    );

    return {
      accessToken: switchResult.accessToken,
      company: {
        id: result.company.id,
        name: result.company.name,
        slug: result.company.slug,
        phone: result.company.phone,
        industry: result.company.industry,
      },
      defaultRoles: result.createdRoles,
    };
  }

  async getBootstrapData() {
    const companyId = this.requireCompanyId();

    const roles = await this.prisma.role.findMany({
      where: {
        companyId,
        deletedAt: null,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        description: true,
        isSystem: true,
        isDefault: true,
        scopePolicy: true,
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });

    return { roles };
  }

  async teamSetup(dto: TeamSetupDto) {
    const companyId = this.requireCompanyId();
    const normalizedEmails = dto.users.map((user) =>
      user.email.trim().toLowerCase(),
    );
    const uniqueEmails = new Set(normalizedEmails);

    if (uniqueEmails.size !== normalizedEmails.length) {
      throw new BadRequestException(
        'Ayni email birden fazla satirda kullanilamaz.',
      );
    }

    const roleIds = Array.from(
      new Set(dto.users.flatMap((user) => user.roleIds)),
    );
    const roles = await this.prisma.role.findMany({
      where: {
        companyId,
        id: { in: roleIds },
        deletedAt: null,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
      },
    });

    const roleMap = new Map(roles.map((role) => [role.id, role]));
    const created: Array<Record<string, unknown>> = [];
    const failed: Array<Record<string, unknown>> = [];

    for (const userInput of dto.users) {
      const missingRoleId = userInput.roleIds.find(
        (roleId) => !roleMap.has(roleId),
      );

      if (missingRoleId) {
        failed.push({
          email: userInput.email,
          reason: 'Gecersiz role secimi.',
        });
        continue;
      }

      try {
        const createdUser = await this.createTeamUser(
          companyId,
          userInput,
          roleMap,
        );
        created.push(createdUser);
      } catch (error) {
        failed.push({
          email: userInput.email,
          reason:
            error instanceof Error
              ? error.message
              : 'Bilinmeyen bir hata olustu.',
        });
      }
    }

    return {
      summary: {
        requested: dto.users.length,
        created: created.length,
        failed: failed.length,
      },
      created,
      failed,
    };
  }

  private async createTeamUser(
    companyId: string,
    userInput: TeamSetupUserDto,
    roleMap: Map<string, { id: string; name: string }>,
  ) {
    const email = userInput.email.trim().toLowerCase();
    const generatedPassword = !userInput.tempPassword;
    const tempPassword = userInput.tempPassword ?? this.generateTempPassword();

    assertStrongPassword(tempPassword);

    const fullName = buildFullName(userInput.firstName, userInput.lastName);
    const status = userInput.status ?? UserStatus.active;

    return this.prisma.$transaction(async (tx) => {
      let user = await tx.user.findUnique({
        where: { email },
      });

      if (!user) {
        const passwordHash = await bcrypt.hash(tempPassword, 10);
        user = await tx.user.create({
          data: {
            email,
            passwordHash,
            fullName,
            firstName: userInput.firstName.trim(),
            lastName: userInput.lastName.trim(),
            status,
            firstLoginRequired: userInput.firstLoginRequired ?? true,
            activeCompanyId: companyId,
          },
        });
      } else {
        const existingMembership = await tx.userCompany.findFirst({
          where: {
            companyId,
            userId: user.id,
          },
          select: { id: true },
        });

        if (existingMembership) {
          throw new ConflictException('Bu kullanici zaten workspace uyesi.');
        }

        user = await tx.user.update({
          where: { id: user.id },
          data: {
            fullName: user.fullName || fullName,
            firstName: user.firstName ?? userInput.firstName.trim(),
            lastName: user.lastName ?? userInput.lastName.trim(),
            status,
            firstLoginRequired: userInput.firstLoginRequired ?? true,
            activeCompanyId: user.activeCompanyId ?? companyId,
          },
        });
      }

      await tx.userCompany.create({
        data: {
          userId: user.id,
          companyId,
          role: this.inferMembershipRole(
            userInput.roleIds.map((roleId) => roleMap.get(roleId)!.name),
          ),
          isActive: status === UserStatus.active,
        },
      });

      await tx.userRole.createMany({
        data: userInput.roleIds.map((roleId) => ({
          userId: user!.id,
          roleId,
        })),
        skipDuplicates: true,
      });

      return {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        generatedPassword,
        tempPassword,
        roleIds: userInput.roleIds,
        firstLoginRequired: user.firstLoginRequired,
        status: user.status,
      };
    });
  }

  private inferMembershipRole(roleNames: string[]) {
    if (roleNames.some((roleName) => roleName === 'Super Admin')) {
      return MembershipRole.admin;
    }

    if (roleNames.some((roleName) => roleName === 'Manager')) {
      return MembershipRole.admin;
    }

    return MembershipRole.member;
  }

  private generateTempPassword() {
    return `Tmp${generatePlainToken(6)}A1`;
  }

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();
    if (!companyId) {
      throw new BadRequestException('Company context bulunamadi.');
    }
    return companyId;
  }

  private async createUniqueSlug(companyName: string) {
    const baseSlug = slugify(companyName);
    if (!baseSlug) {
      throw new BadRequestException('Gecerli bir company name gerekli.');
    }

    let slug = baseSlug;
    let index = 1;

    while (
      await this.prisma.company.findUnique({
        where: { slug },
        select: { id: true },
      })
    ) {
      index += 1;
      slug = `${baseSlug}-${index}`;
    }

    return slug;
  }
}
