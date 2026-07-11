import { Injectable, OnModuleInit } from '@nestjs/common';
import * as cron from 'node-cron';
import { CampaignsService } from './campaigns.service';

@Injectable()
export class CampaignSchedulerService implements OnModuleInit {
  constructor(private readonly campaigns: CampaignsService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') {
      return;
    }

    cron.schedule('* * * * *', async () => {
      await this.campaigns.launchDueScheduledCampaigns();
    });
  }
}
