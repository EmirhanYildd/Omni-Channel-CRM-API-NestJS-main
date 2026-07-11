import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MembershipRole, Prisma, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { RequestContextService } from '../../common/logger/request-context.service';
import {
  ALL_PERMISSION_KEYS,
  fullAccessScopePolicy,
} from '../../common/rbac/permission-catalog';
import { RbacProvisioningService } from '../../common/rbac/rbac-provisioning.service';
import {
  assertStrongPassword,
  buildFullName,
} from '../../common/security/password-policy';
import { generatePlainToken } from '../../common/security/token.util';
import { ListAdminUsersDto } from './dto/list-admin-users.dto';
import { CreateAdminUserDto } from './dto/create-admin-user.dto';
import { UpdateAdminUserDto } from './dto/update-admin-user.dto';
import { UpdateAdminUserStatusDto } from './dto/update-admin-user-status.dto';
import { ListRolesDto } from './dto/list-roles.dto';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { DuplicateRoleDto } from './dto/duplicate-role.dto';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

@Injectable()
export class SystemAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: RequestContextService,
    private readonly rbacProvisioning: RbacProvisioningService,
  ) {}

  async listUsers(query: ListAdminUsersDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where = {
      companyId,
      ...(query.status ? { user: { status: query.status } } : {}),
      ...(query.roleId
        ? {
            user: {
              ...(query.status ? { status: query.status } : {}),
              userRoles: {
                some: {
                  roleId: query.roleId,
                  role: { companyId, deletedAt: null },
                },
              },
            },
          }
        : {}),
      ...(q
        ? {
            user: {
              ...(query.status ? { status: query.status } : {}),
              ...(query.roleId
                ? {
                    userRoles: {
                      some: {
                        roleId: query.roleId,
                        role: { companyId, deletedAt: null },
                      },
                    },
                  }
                : {}),
              OR: [
                { fullName: { contains: q, mode: 'insensitive' as const } },
                { email: { contains: q, mode: 'insensitive' as const } },
                { phone: { contains: q, mode: 'insensitive' as const } },
              ],
            },
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.userCompany.findMany({
        where,
        include: {
          user: {
            include: {
              userRoles: {
                where: {
                  role: {
                    companyId,
                    deletedAt: null,
                  },
                },
                select: {
                  role: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.userCompany.count({ where }),
    ]);

    return {
      items: items.map((membership) => ({
        id: membership.user.id,
        membershipId: membership.id,
        fullName: membership.user.fullName,
        email: membership.user.email,
        status: membership.user.status,
        workspaceRole: membership.role,
        phone: membership.user.phone,
        title: membership.user.title,
        department: membership.user.department,
        lastLoginAt: membership.user.lastLoginAt,
        lastActiveAt: membership.user.lastActiveAt,
        roles: membership.user.userRoles.map((assignment) => assignment.role),
        createdAt: membership.user.createdAt,
      })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async createUser(dto: CreateAdminUserDto) {
    const companyId = this.requireCompanyId();
    const roles = await this.getRolesOrThrow(companyId, dto.roleIds);
    const generatedPassword = !dto.tempPassword;
    const tempPassword = dto.tempPassword ?? this.generateTempPassword();

    assertStrongPassword(tempPassword);

    const email = dto.email.trim().toLowerCase();
    const fullName = buildFullName(dto.firstName, dto.lastName);
    const status = dto.status ?? UserStatus.active;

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
            firstName: dto.firstName.trim(),
            lastName: dto.lastName.trim(),
            phone: dto.phone?.trim() ?? null,
            title: dto.title?.trim() ?? null,
            department: dto.department?.trim() ?? null,
            status,
            firstLoginRequired: dto.firstLoginRequired ?? true,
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
            firstName: user.firstName ?? dto.firstName.trim(),
            lastName: user.lastName ?? dto.lastName.trim(),
            phone: dto.phone?.trim() ?? user.phone,
            title: dto.title?.trim() ?? user.title,
            department: dto.department?.trim() ?? user.department,
            status,
            firstLoginRequired: dto.firstLoginRequired ?? true,
            activeCompanyId: user.activeCompanyId ?? companyId,
          },
        });
      }

      await tx.userCompany.create({
        data: {
          userId: user.id,
          companyId,
          role: this.inferMembershipRole(roles.map((role) => role.name)),
          isActive: status === UserStatus.active,
        },
      });

      await tx.userRole.createMany({
        data: roles.map((role) => ({
          userId: user!.id,
          roleId: role.id,
        })),
        skipDuplicates: true,
      });

      return {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        generatedPassword,
        tempPassword,
        roleIds: roles.map((role) => role.id),
        status: user.status,
      };
    });
  }

  async getUserById(userId: string) {
    const companyId = this.requireCompanyId();

    const membership = await this.prisma.userCompany.findFirst({
      where: {
        companyId,
        userId,
      },
      include: {
        user: {
          include: {
            userRoles: {
              where: {
                role: {
                  companyId,
                  deletedAt: null,
                },
              },
              select: {
                role: {
                  select: {
                    id: true,
                    name: true,
                    description: true,
                    scopePolicy: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!membership) {
      throw new NotFoundException('Kullanici bulunamadi.');
    }

    return {
      id: membership.user.id,
      fullName: membership.user.fullName,
      firstName: membership.user.firstName,
      lastName: membership.user.lastName,
      email: membership.user.email,
      phone: membership.user.phone,
      title: membership.user.title,
      department: membership.user.department,
      status: membership.user.status,
      firstLoginRequired: membership.user.firstLoginRequired,
      workspaceRole: membership.role,
      lastLoginAt: membership.user.lastLoginAt,
      lastActiveAt: membership.user.lastActiveAt,
      roles: membership.user.userRoles.map((assignment) => assignment.role),
      createdAt: membership.user.createdAt,
      updatedAt: membership.user.updatedAt,
    };
  }

  async updateUser(userId: string, dto: UpdateAdminUserDto) {
    const companyId = this.requireCompanyId();
    const membership = await this.prisma.userCompany.findFirst({
      where: {
        companyId,
        userId,
      },
      include: {
        user: true,
      },
    });

    if (!membership) {
      throw new NotFoundException('Kullanici bulunamadi.');
    }

    const roles = dto.roleIds
      ? await this.getRolesOrThrow(companyId, dto.roleIds)
      : null;

    if (dto.tempPassword) {
      assertStrongPassword(dto.tempPassword);
    }

    const updatedUserId = await this.prisma.$transaction(async (tx) => {
      const nextFirstName = dto.firstName?.trim() ?? membership.user.firstName;
      const nextLastName = dto.lastName?.trim() ?? membership.user.lastName;
      const nextFullName =
        nextFirstName || nextLastName
          ? buildFullName(nextFirstName ?? '', nextLastName)
          : membership.user.fullName;

      const passwordHash = dto.tempPassword
        ? await bcrypt.hash(dto.tempPassword, 10)
        : undefined;

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          email: dto.email?.trim().toLowerCase() ?? membership.user.email,
          firstName: nextFirstName,
          lastName: nextLastName,
          fullName: nextFullName,
          phone: dto.phone !== undefined ? dto.phone : membership.user.phone,
          title: dto.title !== undefined ? dto.title : membership.user.title,
          department:
            dto.department !== undefined
              ? dto.department
              : membership.user.department,
          status: dto.status ?? membership.user.status,
          firstLoginRequired:
            dto.firstLoginRequired ?? membership.user.firstLoginRequired,
          passwordHash,
          passwordChangedAt: passwordHash ? new Date() : membership.user.passwordChangedAt,
        },
      });

      if (dto.status) {
        await tx.userCompany.update({
          where: { id: membership.id },
          data: {
            isActive: dto.status === UserStatus.active,
          },
        });
      }

      if (roles) {
        await tx.userRole.deleteMany({
          where: {
            userId,
            role: {
              companyId,
            },
          },
        });

        await tx.userRole.createMany({
          data: roles.map((role) => ({
            userId,
            roleId: role.id,
          })),
          skipDuplicates: true,
        });

        await tx.userCompany.update({
          where: { id: membership.id },
          data: {
            role: this.inferMembershipRole(roles.map((role) => role.name)),
          },
        });
      }

      return updatedUser.id;
    });

    return this.getUserById(updatedUserId);
  }

  async updateUserStatus(userId: string, dto: UpdateAdminUserStatusDto) {
    return this.updateUser(userId, { status: dto.status });
  }

  listPermissionCatalog() {
    return {
      items: [...ALL_PERMISSION_KEYS],
      defaultScopePolicy: fullAccessScopePolicy,
    };
  }

  async listRoles(query: ListRolesDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where = {
      companyId,
      deletedAt: null,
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
      this.prisma.role.findMany({
        where,
        include: {
          _count: {
            select: {
              userRoles: true,
            },
          },
        },
        orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
        skip,
        take: limit,
      }),
      this.prisma.role.count({ where }),
    ]);

    return {
      items: items.map((role) => ({
        id: role.id,
        name: role.name,
        description: role.description,
        isSystem: role.isSystem,
        isDefault: role.isDefault,
        scopePolicy: role.scopePolicy,
        usersCount: role._count.userRoles,
        updatedAt: role.updatedAt,
      })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async createRole(dto: CreateRoleDto) {
    const companyId = this.requireCompanyId();
    await this.assertPermissionKeys(dto.permissionKeys);

    const roleId = await this.prisma.$transaction(async (tx) => {
      await this.rbacProvisioning.ensurePermissionCatalog(tx);

      const permissions = await tx.permission.findMany({
        where: { key: { in: dto.permissionKeys } },
        select: { id: true },
      });

      const role = await tx.role.create({
        data: {
          companyId,
          name: dto.name.trim(),
          description: dto.description?.trim() ?? null,
          scopePolicy: dto.scopePolicy
            ? (dto.scopePolicy as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
      });

      await this.rbacProvisioning.syncRolePermissions(
        tx,
        role.id,
        permissions.map((permission) => permission.id),
      );

      return role.id;
    });

    return this.getRoleById(roleId);
  }

  async getRoleById(roleId: string) {
    const companyId = this.requireCompanyId();

    const role = await this.prisma.role.findFirst({
      where: {
        id: roleId,
        companyId,
        deletedAt: null,
      },
      include: {
        rolePermissions: {
          include: {
            permission: {
              select: {
                key: true,
              },
            },
          },
        },
        userRoles: {
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!role) {
      throw new NotFoundException('Role bulunamadi.');
    }

    return {
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      isDefault: role.isDefault,
      isActive: role.isActive,
      scopePolicy: role.scopePolicy,
      permissionKeys: role.rolePermissions.map(
        (assignment) => assignment.permission.key,
      ),
      assignedUsers: role.userRoles.map((assignment) => assignment.user),
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
    };
  }

  async updateRole(roleId: string, dto: UpdateRoleDto) {
    const companyId = this.requireCompanyId();
    const role = await this.prisma.role.findFirst({
      where: {
        id: roleId,
        companyId,
        deletedAt: null,
      },
      select: {
        id: true,
      },
    });

    if (!role) {
      throw new NotFoundException('Role bulunamadi.');
    }

    if (dto.permissionKeys) {
      await this.assertPermissionKeys(dto.permissionKeys);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { id: roleId },
        data: {
          name: dto.name?.trim(),
          description: dto.description !== undefined ? dto.description : undefined,
          scopePolicy:
            dto.scopePolicy !== undefined
              ? (dto.scopePolicy as Prisma.InputJsonValue)
              : undefined,
        },
      });

      if (dto.permissionKeys) {
        const permissions = await tx.permission.findMany({
          where: { key: { in: dto.permissionKeys } },
          select: { id: true },
        });

        await this.rbacProvisioning.syncRolePermissions(
          tx,
          roleId,
          permissions.map((permission) => permission.id),
        );
      }

    });

    return this.getRoleById(roleId);
  }

  async duplicateRole(roleId: string, dto: DuplicateRoleDto) {
    const role = await this.getRoleById(roleId);

    return this.createRole({
      name: dto.name,
      description: role.description ?? undefined,
      permissionKeys: role.permissionKeys,
      scopePolicy:
        (role.scopePolicy as Record<string, unknown> | null) ?? undefined,
    });
  }

  async deleteRole(roleId: string) {
    const companyId = this.requireCompanyId();
    const role = await this.prisma.role.findFirst({
      where: {
        id: roleId,
        companyId,
        deletedAt: null,
      },
      include: {
        _count: {
          select: {
            userRoles: true,
          },
        },
      },
    });

    if (!role) {
      throw new NotFoundException('Role bulunamadi.');
    }

    if (role.isSystem) {
      throw new BadRequestException('System role silinemez.');
    }

    if (role._count.userRoles > 0) {
      throw new ConflictException(
        'Uzerinde kullanici bulunan role silinmeden once kullanicilar tasinmalidir.',
      );
    }

    await this.prisma.role.update({
      where: { id: roleId },
      data: {
        deletedAt: new Date(),
        isActive: false,
      },
    });

    return { deleted: true };
  }

  async listAuditLogs(query: ListAuditLogsDto) {
    const companyId = this.requireCompanyId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    const createdAtFilter: { gte?: Date; lte?: Date } = {};

    if (query.dateFrom) {
      createdAtFilter.gte = new Date(query.dateFrom);
    }

    if (query.dateTo) {
      createdAtFilter.lte = new Date(query.dateTo);
    }

    const where = {
      companyId,
      ...(query.actorUserId ? { userId: query.actorUserId } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(Object.keys(createdAtFilter).length
        ? { createdAt: createdAtFilter }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    const actorIds = Array.from(
      new Set(items.map((item) => item.userId).filter((value): value is string => Boolean(value))),
    );
    const actors = actorIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, fullName: true, email: true },
        })
      : [];

    const actorMap = new Map(actors.map((actor) => [actor.id, actor]));

    return {
      items: items.map((item) => ({
        ...item,
        actor: item.userId ? actorMap.get(item.userId) ?? null : null,
      })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  private requireCompanyId() {
    const companyId = this.ctx.getCompanyId();

    if (!companyId) {
      throw new BadRequestException('Company context bulunamadi.');
    }

    return companyId;
  }

  private async getRolesOrThrow(companyId: string, roleIds: string[]) {
    const uniqueRoleIds = Array.from(new Set(roleIds));

    const roles = await this.prisma.role.findMany({
      where: {
        companyId,
        id: { in: uniqueRoleIds },
        deletedAt: null,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
      },
    });

    if (roles.length !== uniqueRoleIds.length) {
      throw new BadRequestException('Role secimlerinden biri gecersiz.');
    }

    return roles;
  }

  private async assertPermissionKeys(permissionKeys: string[]) {
    const invalid = permissionKeys.filter(
      (permissionKey) => !ALL_PERMISSION_KEYS.includes(permissionKey as never),
    );

    if (invalid.length) {
      throw new BadRequestException(
        `Gecersiz permission key degerleri: ${invalid.join(', ')}`,
      );
    }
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
}
