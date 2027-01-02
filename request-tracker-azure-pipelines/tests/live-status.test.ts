import { describe, expect, it } from 'vitest';
import { liveStatus } from '../scripts/shared/live-status.mjs';
import { ReleaseError } from '../scripts/shared/release-error.mjs';

const check = { stage: 'prod', runId: 42, files: 5, runUrl: 'https://example.test/run/42' };

describe('published result of a live check', () => {
  it('GIVEN matching files WHEN published THEN the stage succeeded and links to its run', () => {
    expect(liveStatus(check)).toEqual({
      context: { genre: 'request-tracker-live', name: 'prod' },
      targetUrl: 'https://example.test/run/42',
      state: 'succeeded',
      description: 'prod: all 5 live files match run 42',
    });
  });

  it('GIVEN a direct deploy changed a file WHEN published THEN it failed and names the file', () => {
    const mismatch = new ReleaseError('LIVE_MISMATCH', 'Not the sealed bundle', { changed: ['index.html'] });
    const status = liveStatus(check, mismatch);
    expect(status.state).toBe('failed');
    expect(status.description).toContain('index.html');
  });

  it.each([
    ['the app never opened', new ReleaseError('LIVE_APP_NOT_OPEN', 'Did not open'), 'LIVE_APP_NOT_OPEN'],
    ['the browser crashed', new Error('Target closed'), 'UNEXPECTED'],
  ])('GIVEN %s WHEN published THEN it is an error, neither a match nor a mismatch', (_case, failure, code) => {
    const status = liveStatus(check, failure);
    expect(status.state).toBe('error');
    expect(status.description).toContain(code);
  });
});
