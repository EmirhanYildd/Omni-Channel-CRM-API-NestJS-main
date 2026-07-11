import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { TenantModule } from '../../common/tenant/tenant.module';
import { LoggingModule } from '../../common/logger/logging.module';
import { RbacModule } from '../../common/rbac/rbac.module';
import { CommunicationsModule } from '../../communications/communications.module';
import { CampaignsController } from './campaigns.controller';
import { CampaignsService } from './campaigns.service';
import { CampaignSchedulerService } from './campaign-scheduler.service';

@Module({
  imports: [
    PrismaModule,
    TenantModule,
    LoggingModule,
    RbacModule,
    CommunicationsModule,
  ],
  controllers: [CampaignsController],
  providers: [CampaignsService, CampaignSchedulerService],
  exports: [CampaignsService],
})
export class CampaignsModule {}
