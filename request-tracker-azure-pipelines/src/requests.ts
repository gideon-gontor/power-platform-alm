export const STATUSES = ['New', 'In progress', 'Done'] as const;
export const PRIORITIES = ['Low', 'Medium', 'High'] as const;

export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

/** One row of the SharePoint Requests list, flattened for the UI. */
export interface RequestItem {
  id: string;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assignedTo: string;
}

const PRIORITY_RANK: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };

/** Sorts a copy of the requests with High priority first. Equal priorities keep their order. */
export function sortByPriority(requests: readonly RequestItem[]): RequestItem[] {
  return [...requests].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
}

/** How many requests are not Done. */
export function countOpen(requests: readonly RequestItem[]): number {
  return requests.filter((request) => request.status !== 'Done').length;
}

/** How many open requests are High priority. */
export function countHighPriority(requests: readonly RequestItem[]): number {
  return requests.filter((r) => r.status !== 'Done' && r.priority === 'High').length;
}

/** The next step in New → In progress → Done, or null when the request is done. */
export function nextStatus(status: Status): Status | null {
  return STATUSES[STATUSES.indexOf(status) + 1] ?? null;
}
