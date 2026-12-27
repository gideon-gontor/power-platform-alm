import { describe, expect, it } from 'vitest';
import { countHighPriority, countOpen, nextStatus, sortByPriority, type RequestItem } from '../src/requests';

function request(id: string, over: Partial<RequestItem> = {}): RequestItem {
  return { id, title: id, description: '', status: 'New', priority: 'Medium', assignedTo: '', ...over };
}

describe('request rules', () => {
  it('GIVEN mixed priorities WHEN sorted THEN High is first and ties keep their order', () => {
    const input = [request('low', { priority: 'Low' }), request('m1'), request('high', { priority: 'High' }), request('m2')];
    expect(sortByPriority(input).map((r) => r.id)).toEqual(['high', 'm1', 'm2', 'low']);
    expect(input[0].id).toBe('low');
  });

  it('GIVEN one finished request WHEN counting open ones THEN it is left out', () => {
    expect(countOpen([request('a'), request('b', { status: 'In progress' }), request('c', { status: 'Done' })])).toBe(2);
  });

  it('GIVEN High requests WHEN counting them THEN finished ones are left out', () => {
    const high = { priority: 'High' } as const;
    expect(countHighPriority([request('a', high), request('b', { ...high, status: 'Done' }), request('c')])).toBe(1);
  });

  it('GIVEN each status WHEN moved on THEN it follows New, In progress, Done and stops', () => {
    expect(nextStatus('New')).toBe('In progress');
    expect(nextStatus('In progress')).toBe('Done');
    expect(nextStatus('Done')).toBeNull();
  });
});
