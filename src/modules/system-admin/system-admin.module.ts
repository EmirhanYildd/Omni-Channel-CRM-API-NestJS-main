import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { TenantModule } from '../../common/tenant/tenant.module';
import { LoggingModule } from '../../common/logger/logging.module';
import { RbacModule } from '../../common/rbac/rbac.module';
import { SystemAdminController } from './system-admin.controller';
import { SystemAdminService } from './system-admin.service';

@Module({
  imports: [PrismaModule, TenantModule, LoggingModule, RbacModule],
  controllers: [SystemAdminController],
  providers: [SystemAdminService],
  exports: [SystemAdminService],
})
export class SystemAdminModule {}
