// Usage: npm run check-live -- dev|test|prod [runId]
// Compares the live app with the bundle of its last release, or of the run you name. Catches a deploy
// made straight from the ms CLI, which the pipeline never sees. Doesn't touch the app; the result is
// published as a status on the released commit, where other tools can read it.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPipeline } from './shared/azure-devops.mjs';
import { bundleRunOf, withBundle } from './shared/bundle.mjs';
import { checkLiveApp } from './shared/live-app.mjs';
import { lastDeployedRun } from './shared/live-record.mjs';
import { liveStatus } from './shared/live-status.mjs';
import { log, runScript } from './shared/log.mjs';
import { verifyRelease } from './shared/release.mjs';
import { ReleaseError } from './shared/release-error.mjs';

const environments = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'environments');

await runScript(async () => {
  const stage = process.argv[2] ?? '';
  const target = JSON.parse(readFileSync(join(environments, 'stages.json'), 'utf8'))[stage];
  const asked = process.argv[3] === undefined ? null : Number(process.argv[3]);
  if (!target || (asked !== null && !Number.isInteger(asked))) {
    throw new ReleaseError('USAGE', 'Use: npm run check-live -- dev|test|prod [runId]');
  }
  const pipeline = openPipeline(join(environments, 'pipeline.json'));
  const runId = asked ?? lastDeployedRun(await pipeline.getApproved(), stage);
  const run = await pipeline.getRun(runId);
  const bundleRun = bundleRunOf(run);
  const release = await withBundle(pipeline, bundleRun, verifyRelease);
  log('info', 'checking_live', { stage, runId, bundleRun, commit: release.commit });
  const files = Object.keys(release.files).length;
  const publish = async (failure) => {
    const status = liveStatus({ stage, runId, files, runUrl: run._links.web.href }, failure);
    await pipeline.addCommitStatus(run.repository.id, release.commit, status);
    log('info', 'result_published', { stage, commit: release.commit, state: status.state });
  };

  try {
    await checkLiveApp(stage, target.appId, release);
  } catch (failure) {
    // The check's own error matters most, so a publishing problem is logged and doesn't replace it.
    await publish(failure).catch((error) =>
      log('error', 'result_not_published', { stage, code: error.code, message: error.message }),
    );
    throw failure;
  }
  log('info', 'live_files_match', { stage, commit: release.commit, files });
  await publish();
});
