// Usage: AZURE_DEVOPS_TOKEN=... node scripts/confirm-live.mjs <runId> dev|test|prod
// Runs in the pipeline after each pause. Fails the stage unless `npm run release` resumed it, which it
// only does once the live files match.
import { join } from 'node:path';
import { openPipeline } from './shared/azure-devops.mjs';
import { assertLiveChecked } from './shared/live-record.mjs';
import { log, runScript } from './shared/log.mjs';
import { ReleaseError } from './shared/release-error.mjs';

await runScript(async () => {
  const [runId, stage] = [Number(process.argv[2]), process.argv[3] ?? ''];
  if (!Number.isInteger(runId) || !stage) {
    throw new ReleaseError('USAGE', 'Use: node scripts/confirm-live.mjs <runId> dev|test|prod');
  }
  const pipeline = openPipeline(join('environments', 'pipeline.json'), process.env.AZURE_DEVOPS_TOKEN);
  assertLiveChecked(await pipeline.getApproved(), runId, stage);
  log('info', 'live_check_confirmed', { runId, stage });
});
