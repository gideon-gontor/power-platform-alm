import { RequestsService } from '../generated';
import type { RequestsRead } from '../generated/models/RequestsModel';

import type { Priority, RequestItem, Status } from './requests';

/** Fields the "New request" form collects. */
export interface NewRequest {
  title: string;
  description: string;
  priority: Priority;
}

function toItem(row: RequestsRead): RequestItem {
  return {
    id: String(row.ID),
    title: row.Title,
    description: row.Description ?? '',
    status: (row.Status?.Value as Status) ?? 'New',
    priority: (row.Priority?.Value as Priority) ?? 'Medium',
    assignedTo: row.AssignedTo?.DisplayName ?? '',
  };
}

/** A failed call to the Requests list, with a stable code the UI and tests can rely on. */
export class RequestsApiError extends Error {
  readonly code = 'REQUESTS_API_FAILED';
  readonly context: { action: string };

  constructor(action: string, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : 'unknown error';
    super(`Could not ${action}: ${detail}`, { cause });
    this.name = 'RequestsApiError';
    this.context = { action };
  }
}

function fail(action: string, error: unknown): never {
  throw new RequestsApiError(action, error);
}

/** Loads every request, newest first. */
export async function loadRequests(): Promise<RequestItem[]> {
  const result = await RequestsService.getAll({ orderBy: ['ID desc'] });
  if (!result.success) fail('load requests', result.error);
  return (result.data ?? []).map(toItem);
}

/** Creates a request. New requests always start as "New". */
export async function createRequest(input: NewRequest): Promise<RequestItem> {
  const result = await RequestsService.create({
    Title: input.title,
    Description: input.description,
    Priority: input.priority,
    Status: 'New',
  });
  if (!result.success) fail('create the request', result.error);
  return toItem(result.data);
}

/** Saves a new status for one request. */
export async function updateStatus(id: string, status: Status): Promise<RequestItem> {
  const result = await RequestsService.update(id, { Status: status });
  if (!result.success) fail('update the status', result.error);
  return toItem(result.data);
}
