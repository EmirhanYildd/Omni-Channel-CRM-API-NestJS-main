import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { TenantModule } from 'src/common/tenant/tenant.module';
import { RbacModule } from 'src/common/rbac/rbac.module';

@Module({
  imports: [TenantModule, RbacModule],
  controllers: [HealthController],
})
export class HealthModule {}
