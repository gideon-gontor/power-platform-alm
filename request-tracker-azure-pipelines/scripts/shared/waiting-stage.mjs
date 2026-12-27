import { ReleaseError } from './release-error.mjs';

/**
 * Checks that a stage is paused for its deploy. A stage only reaches it after its checks and, for Prod,
 * its approval have passed, so nothing can be deployed ahead of them.
 * @param {Array<{id: string, parentId?: string | null, type: string, name: string, identifier?: string | null, state: string}>} timeline
 * @param {string} stage dev, test or prod.
 */
export function assertStageWaiting(timeline, stage) {
  const byId = new Map(timeline.map((record) => [record.id, record]));
  const stageOf = (record) => {
    let current = record;
    while (current && current.type !== 'Stage') current = byId.get(current.parentId);
    return current?.identifier;
  };
  const waiting = timeline.some(
    (record) =>
      record.type === 'Task' &&
      record.name === 'Wait for the deploy' &&
      record.state === 'inProgress' &&
      stageOf(record) === stage,
  );
  if (!waiting) {
    throw new ReleaseError('STAGE_NOT_WAITING', `${stage} is not waiting for a deploy in this run`, {
      stage,
    });
  }
}

/**
 * Finds the pause that belongs to one run and stage. Its instructions are the exact command to run
 * (azure-pipelines/deploy-stage.yml), so a Prod approval or another run can never match.
 * @param {Array<{id: string, instructions?: string}>} pending
 * @param {number} runId
 * @param {string} stage
 */
export function findDeployApproval(pending, runId, stage) {
  const matches = pending.filter(
    (approval) => approval.instructions === `Run: npm run release -- ${runId} ${stage}`,
  );
  if (matches.length !== 1) {
    throw new ReleaseError('PAUSE_NOT_FOUND', `Could not find the one pause for ${stage}`, {
      runId,
      stage,
      found: matches.length,
    });
  }
  return matches[0];
}
