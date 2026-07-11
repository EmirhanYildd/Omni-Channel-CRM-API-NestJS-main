import { http, unwrapResponse } from '@/lib/api/http';
import type { CustomerSource } from '@/features/customers/customer-source-options';

export type DashboardSummary = {
  variant: 'super_admin' | 'manager' | 'representative';
  shared: {
    totalUsers: number;
    activeUsers: number;
    totalCustomers: number;
    totalPeople: number;
    totalContacts: number;
    sentMessages7d: number;
    openDeals: number;
    pipelineValue: number;
    wonThisMonth: number;
    wonDealsThisMonthCount: number;
    conversionRate: number;
  };
  superAdmin: {
    recentAdminActions: Array<Record<string, unknown>>;
  } | null;
  manager: {
    newCustomers7d: number;
    newPeople7d: number;
    openDeals: number;
    tasksDueToday: number;
    pipelineSnapshot: Array<{
      stage: string;
      _count: { _all: number };
    }>;
    pipelineBoard: Array<{
      id: string;
      label: string;
      totalValue: number;
      count: number;
      items: Array<{
        id: string;
        title: string;
        customerName: string;
        value: number;
        currency: string | null;
      }>;
    }>;
    recentActivity: Array<{
      id: string;
      action: string;
      entity: string;
      createdAt: string;
    }>;
    upcomingTasks: Array<{
      id: string;
      title: string;
      dueDate: string | null;
      priority: string;
      assignee: { id: string; fullName: string } | null;
    }>;
    recentContacts: Array<{
      id: string;
      name: string;
      source: CustomerSource;
      status: string;
      createdAt: string;
    }>;
    topPerformers: Array<{
      userId: string;
      fullName: string;
      dealsClosed: number;
      totalValue: number;
    }>;
  } | null;
  representative: {
    myTasks: Array<Record<string, unknown>>;
    overdueTasks: Array<Record<string, unknown>>;
    myPeople: Array<Record<string, unknown>>;
    myDealsByStage: Array<{
      stage: string;
      _count: { _all: number };
    }>;
    recentCommunications: Array<Record<string, unknown>>;
  } | null;
};

export async function getDashboardSummary() {
  const response = await http.get('/dashboard/summary');
  return unwrapResponse<DashboardSummary>(response.data);
}
