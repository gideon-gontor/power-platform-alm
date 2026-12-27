import { beforeEach, describe, expect, it, vi } from 'vitest';

const service = vi.hoisted(() => ({ getAll: vi.fn(), create: vi.fn(), update: vi.fn() }));
vi.mock('../generated', () => ({ RequestsService: service }));

import { createRequest, loadRequests } from '../src/requestsApi';

describe('Requests list API', () => {
  beforeEach(() => vi.resetAllMocks());

  it('GIVEN a row with empty columns WHEN loaded THEN the UI gets safe defaults', async () => {
    service.getAll.mockResolvedValue({ success: true, data: [{ ID: 7, Title: 'Laptop' }] });
    expect(await loadRequests()).toEqual([
      { id: '7', title: 'Laptop', description: '', status: 'New', priority: 'Medium', assignedTo: '' },
    ]);
  });

  it('GIVEN a new request WHEN saved THEN it starts as New', async () => {
    service.create.mockResolvedValue({ success: true, data: { ID: 1, Title: 'Monitor' } });
    await createRequest({ title: 'Monitor', description: '', priority: 'High' });
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ Status: 'New', Priority: 'High' }));
  });

  it('GIVEN SharePoint refuses WHEN loading THEN the error says what failed', async () => {
    service.getAll.mockResolvedValue({ success: false, error: new Error('Access denied') });
    await expect(loadRequests()).rejects.toMatchObject({
      code: 'REQUESTS_API_FAILED',
      message: 'Could not load requests: Access denied',
    });
  });
});
