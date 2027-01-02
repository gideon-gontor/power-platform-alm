// Usage: npm run release -- <runId> dev|test|prod
// Deploys one waiting stage with your own ms sign-in, checks that the live app serves the same files,
// then resumes the pipeline. Needed while
// Copilot Managed Runtime refuses service principals (microsoft/Copilot-Managed-Runtime issue 67).
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPipeline } from './shared/azure-devops.mjs';
import { bundleRunOf, withBundle } from './shared/bundle.mjs';
import { checkLiveApp } from './shared/live-app.mjs';
import { liveComment } from './shared/live-record.mjs';
import { log, runScript } from './shared/log.mjs';
import { verifyRelease } from './shared/release.mjs';
import { ReleaseError } from './shared/release-error.mjs';
import { checkStage } from './shared/stage.mjs';
import { assertStageWaiting } from './shared/waiting-stage.mjs';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

await runScript(async () => {
  const [runId, stage] = [Number(process.argv[2]), process.argv[3] ?? ''];
  if (!Number.isInteger(runId) || !stage) {
    throw new ReleaseError('USAGE', 'Use: npm run release -- <runId> dev|test|prod');
  }
  const pipeline = openPipeline(join(project, 'environments', 'pipeline.json'));
  const run = await pipeline.getRun(runId);
  assertStageWaiting(await pipeline.getTimeline(runId), stage);
  const bundleRun = bundleRunOf(run);

  await withBundle(pipeline, bundleRun, async (root) => {
    const release = verifyRelease(root);
    const { commit } = release;
    const { appId } = checkStage(stage, readJson(join(project, 'environments', 'stages.json')), readJson(join(root, 'environments', stage, 'ms.config.json')));
    log('info', 'deploying', { stage, commit, runId, bundleRun });

    execSync(`node scripts/use-stage.mjs ${stage}`, { cwd: root, stdio: 'inherit' });
    const ms = join(project, 'node_modules', '.bin', 'ms');
    const output = execSync(`"${ms}" app deploy --non-interactive --json`, { cwd: root, encoding: 'utf8' });
    const result = JSON.parse(output.slice(output.lastIndexOf('\n{') + 1));
    if (!result.success) throw new ReleaseError('DEPLOY_FAILED', `The ${stage} deploy failed`, { stage, commit });

    log('info', 'deployed', { stage, commit, url: result.appPlayUri });

    await checkLiveApp(stage, appId, release);
    log('info', 'live_files_match', { stage, commit, files: Object.keys(release.files).length });
    await pipeline.resume(runId, stage, liveComment(commit, stage));
    log('info', 'resumed', { stage, runId });
  });
});
