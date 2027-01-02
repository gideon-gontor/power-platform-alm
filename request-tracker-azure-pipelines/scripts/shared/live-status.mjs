import { ReleaseError } from './release-error.mjs';

const STATUS_GENRE = 'request-tracker-live';

/**
 * Turns the outcome of a live check into an Azure DevOps commit status, which other tools can read.
 * "failed" means the app serves other files. "error" means nobody could tell, so it must not read as either.
 * @param {{stage: string, runId: number, files: number, runUrl: string}} check
 * @param {unknown} [failure] What the check threw, if it didn't pass.
 */
export function liveStatus({ stage, runId, files, runUrl }, failure) {
  const status = { context: { genre: STATUS_GENRE, name: stage }, targetUrl: runUrl };
  if (failure === undefined) {
    return { ...status, state: 'succeeded', description: `${stage}: all ${files} live files match run ${runId}` };
  }
  const code = failure instanceof ReleaseError ? failure.code : 'UNEXPECTED';
  if (failure instanceof ReleaseError && code === 'LIVE_MISMATCH') {
    const changed = /** @type {string[]} */ (failure.context.changed);
    return { ...status, state: 'failed', description: `${stage}: live files differ from run ${runId}: ${changed.join(', ')}` };
  }
  return { ...status, state: 'error', description: `${stage}: could not check the live files (${code})` };
}
