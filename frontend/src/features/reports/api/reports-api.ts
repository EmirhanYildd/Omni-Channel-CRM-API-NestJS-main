import { http, unwrapResponse } from '@/lib/api/http';

export type ReportsOverview = {
  totals: {
    peopleCount: number;
    accountCount: number;
    openDeals: number;
    pipelineValue: number;
    overdueTasks: number;
    sentMessages7d: number;
  };
  pipelineByStage: Array<{
    stage: string;
    count: number;
    value: number;
  }>;
  taskStatus: Array<{
    status: string;
    count: number;
  }>;
  communicationByChannel: Array<{
    channel: string;
    status: string;
    count: number;
  }>;
  campaignStatus: Array<{
    status: string;
    count: number;
  }>;
  topPerformers: Array<{
    userId: string;
    fullName: string;
    dealsClosed: number;
    totalValue: number;
  }>;
  recentCampaigns: Array<{
    id: string;
    name: string;
    status: string;
    channel: string;
    sentCount: number;
    failedCount: number;
    scheduledAt: string | null;
    launchedAt: string | null;
    createdAt: string;
  }>;
};

export async function getReportsOverview() {
  const response = await http.get('/reports/overview');
  return unwrapResponse<ReportsOverview>(response.data);
}
