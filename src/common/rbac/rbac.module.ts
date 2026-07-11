import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { PermissionsGuard } from '../guards/permissions.guard';
import { RbacProvisioningService } from './rbac-provisioning.service';
import { ScopeAccessService } from './scope-access.service';

@Module({
  imports: [PrismaModule],
  providers: [PermissionsGuard, RbacProvisioningService, ScopeAccessService],
  exports: [PermissionsGuard, RbacProvisioningService, ScopeAccessService],
})
export class RbacModule {}
