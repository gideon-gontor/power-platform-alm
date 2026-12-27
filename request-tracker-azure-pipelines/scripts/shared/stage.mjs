import { ReleaseError } from './release-error.mjs';

/**
 * Checks that a stage's app config points at that stage and nowhere else.
 * @param {string} stage dev, test or prod.
 * @param {Record<string, {appId: string, environmentId: string, siteUrl: string}>} stages environments/stages.json.
 * @param {{appId: string, environmentId: string, repoType: string, connectionReferences?: object}} config The stage's ms.config.json.
 */
export function checkStage(stage, stages, config) {
  const expected = stages[stage];
  if (!expected) {
    throw new ReleaseError('UNKNOWN_STAGE', `There is no stage called "${stage}"`, {
      known: Object.keys(stages),
    });
  }
  const sites = Object.values(config.connectionReferences ?? {}).flatMap((ref) =>
    Object.keys(ref.dataSets ?? {}),
  );
  const problems = [];
  if (config.appId !== expected.appId) problems.push({ field: 'appId', found: config.appId });
  if (config.environmentId !== expected.environmentId)
    problems.push({ field: 'environmentId', found: config.environmentId });
  if (config.repoType !== 'none') problems.push({ field: 'repoType', found: config.repoType });
  if (sites.length !== 1 || sites[0] !== expected.siteUrl)
    problems.push({ field: 'siteUrl', found: sites });
  if (problems.length > 0) {
    throw new ReleaseError('STAGE_MISMATCH', `The ${stage} config points somewhere else`, {
      stage,
      problems,
    });
  }
  return expected;
}
