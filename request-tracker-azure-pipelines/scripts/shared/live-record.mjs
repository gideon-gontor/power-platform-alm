import { ReleaseError } from './release-error.mjs';

const instructionsFor = (runId, stage) => `Run: npm run release -- ${runId} ${stage}`;
const newestFirst = (a, b) => Date.parse(b.lastModifiedOn) - Date.parse(a.lastModifiedOn);
const commentOf = (approval) => approval.steps?.map((step) => step.comment ?? '').join('\n') ?? '';

/** The comment that resumes a stage, written only after the live files were compared. */
export function liveComment(commit, stage) {
  return `Deployed ${commit.slice(0, 7)} to ${stage}. Live files match.`;
}

/**
 * Stops a stage that was resumed without the live check, for example with the Resume button. A stage
 * that was rerun has several pauses, and the newest one counts.
 * @param {Array<{instructions?: string, lastModifiedOn: string, steps?: Array<{comment?: string}>}>} approved
 * @param {number} runId
 * @param {string} stage
 */
export function assertLiveChecked(approved, runId, stage) {
  const pattern = new RegExp(`^Deployed [0-9a-f]{7} to ${stage}\\. Live files match\\.$`, 'm');
  const pause = approved
    .filter((approval) => approval.instructions === instructionsFor(runId, stage))
    .sort(newestFirst)[0];
  if (!pause || !pattern.test(commentOf(pause))) {
    throw new ReleaseError('LIVE_NOT_CHECKED', `${stage} was resumed without checking the live app`, {
      runId,
      stage,
      comment: pause ? commentOf(pause) : null,
    });
  }
}

/**
 * Finds the last run that deployed a stage with `npm run release`.
 * @param {Array<{instructions?: string, lastModifiedOn: string, steps?: Array<{comment?: string}>}>} approved
 * @param {string} stage
 * @returns {number} Run ID.
 */
export function lastDeployedRun(approved, stage) {
  const runs = approved
    .filter((approval) => commentOf(approval).startsWith('Deployed '))
    .sort(newestFirst)
    .map((approval) => approval.instructions?.match(/^Run: npm run release -- (\d+) (\w+)$/))
    .filter((match) => match?.[2] === stage);
  if (runs.length === 0) {
    throw new ReleaseError('NO_RELEASE_FOUND', `No recent release of ${stage}. Add a run ID to the command.`, { stage });
  }
  return Number(runs[0][1]);
}
