import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { TenantModule } from '../../common/tenant/tenant.module';
import { LoggingModule } from '../../common/logger/logging.module';
import { RbacModule } from '../../common/rbac/rbac.module';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';

@Module({
  imports: [PrismaModule, TenantModule, LoggingModule, RbacModule],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
