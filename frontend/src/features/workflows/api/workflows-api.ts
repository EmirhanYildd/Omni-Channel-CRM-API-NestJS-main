import { http, unwrapResponse } from '@/lib/api/http';
import type { PaginatedResponse, PaginationParams } from '@/lib/api/pagination';

export type WorkflowRule = {
  id: string;
  name: string;
  description: string | null;
  eventKey: 'customer_created' | 'deal_stage_changed' | 'task_overdue';
  enabled: boolean;
  conditions: Record<string, unknown> | null;
  action: Record<string, unknown>;
  createdById: string | null;
  runCount: number;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type WorkflowRun = {
  id: string;
  workflowRuleId: string;
  companyId: string;
  status: 'success' | 'failed' | 'skipped';
  eventSnapshot: Record<string, unknown>;
  result: Record<string, unknown> | null;
  errorMessage: string | null;
  createdAt: string;
  finishedAt: string | null;
};

export async function listWorkflowRules(
  params?: PaginationParams & {
    eventKey?: string;
  },
) {
  const response = await http.get('/workflow-rules', {
    params,
  });
  return unwrapResponse<PaginatedResponse<WorkflowRule>>(response.data);
}

export async function getWorkflowRule(id: string) {
  const response = await http.get(`/workflow-rules/${id}`);
  return unwrapResponse<WorkflowRule>(response.data);
}

export async function createWorkflowRule(input: {
  name: string;
  description?: string;
  eventKey: WorkflowRule['eventKey'];
  enabled?: boolean;
  conditions?: Record<string, unknown>;
  action: Record<string, unknown>;
}) {
  const response = await http.post('/workflow-rules', input);
  return unwrapResponse<WorkflowRule>(response.data);
}

export async function updateWorkflowRule(
  id: string,
  input: {
    name?: string;
    description?: string;
    eventKey?: WorkflowRule['eventKey'];
    enabled?: boolean;
    conditions?: Record<string, unknown>;
    action?: Record<string, unknown>;
  },
) {
  const response = await http.patch(`/workflow-rules/${id}`, input);
  return unwrapResponse<WorkflowRule>(response.data);
}

export async function deleteWorkflowRule(id: string) {
  const response = await http.delete(`/workflow-rules/${id}`);
  return unwrapResponse<WorkflowRule>(response.data);
}

export async function listWorkflowRuns(id: string, params?: PaginationParams) {
  const response = await http.get(`/workflow-rules/${id}/runs`, { params });
  return unwrapResponse<PaginatedResponse<WorkflowRun>>(response.data);
}

export async function getWorkflowRun(runId: string) {
  const response = await http.get(`/workflow-rules/runs/${runId}`);
  return unwrapResponse<WorkflowRun & { communicationRecords: Array<Record<string, unknown>> }>(
    response.data,
  );
}
