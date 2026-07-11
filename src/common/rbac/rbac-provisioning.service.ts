import { Injectable } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@prisma/client';
import { DEFAULT_ROLE_PRESETS } from './default-role-presets';
import { ALL_PERMISSION_KEYS } from './permission-catalog';

type DbClient = PrismaClient | Prisma.TransactionClient;

@Injectable()
export class RbacProvisioningService {
  async ensurePermissionCatalog(db: DbClient) {
    for (const key of ALL_PERMISSION_KEYS) {
      await db.permission.upsert({
        where: { key },
        update: { description: key },
        create: { key, description: key },
      });
    }
  }

  async provisionCompanyDefaults(
    db: DbClient,
    companyId: string,
    ownerUserId?: string,
  ) {
    await this.ensurePermissionCatalog(db);

    const permissions = await db.permission.findMany({
      where: { key: { in: [...ALL_PERMISSION_KEYS] } },
      select: { id: true, key: true },
    });

    const permissionIdsByKey = new Map(
      permissions.map((permission) => [permission.key, permission.id]),
    );

    const createdRoles: Record<string, string> = {};

    for (const preset of DEFAULT_ROLE_PRESETS) {
      const role = await db.role.upsert({
        where: {
          companyId_name: {
            companyId,
            name: preset.name,
          },
        },
        update: {
          description: preset.description,
          isSystem: true,
          isDefault: preset.isDefault ?? false,
          isActive: true,
          deletedAt: null,
          scopePolicy: preset.scopePolicy,
        },
        create: {
          companyId,
          name: preset.name,
          description: preset.description,
          isSystem: true,
          isDefault: preset.isDefault ?? false,
          scopePolicy: preset.scopePolicy,
        },
      });

      createdRoles[preset.name] = role.id;

      await this.syncRolePermissions(
        db,
        role.id,
        preset.permissionKeys.map(
          (permissionKey) => permissionIdsByKey.get(permissionKey)!,
        ),
      );
    }

    if (ownerUserId) {
      const superAdminRoleId = createdRoles['Super Admin'];

      if (superAdminRoleId) {
        await db.userRole.upsert({
          where: {
            userId_roleId: {
              userId: ownerUserId,
              roleId: superAdminRoleId,
            },
          },
          update: {},
          create: {
            userId: ownerUserId,
            roleId: superAdminRoleId,
          },
        });
      }
    }

    return createdRoles;
  }

  async syncRolePermissions(
    db: DbClient,
    roleId: string,
    permissionIds: string[],
  ) {
    await db.rolePermission.deleteMany({
      where: { roleId },
    });

    if (!permissionIds.length) {
      return;
    }

    await db.rolePermission.createMany({
      data: permissionIds.map((permissionId) => ({
        roleId,
        permissionId,
      })),
      skipDuplicates: true,
    });
  }
}
