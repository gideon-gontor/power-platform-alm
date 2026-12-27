import { ReleaseError } from './release-error.mjs';

/**
 * Checks that a stage's identity is refused on every other stage's site.
 * @param {string} stage dev, test or prod.
 * @param {Record<string, number>} statusByStage HTTP status Graph gave for each other stage's site.
 */
export function assertOtherSitesRefused(stage, statusByStage) {
  const notRefused = Object.entries(statusByStage).filter(([, status]) => status !== 403);
  if (notRefused.length > 0) {
    throw new ReleaseError('STAGE_NOT_ISOLATED', `The ${stage} identity was not refused elsewhere`, {
      stage,
      statusByStage,
    });
  }
}
