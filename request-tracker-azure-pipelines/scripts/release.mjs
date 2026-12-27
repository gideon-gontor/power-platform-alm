// Usage: npm run release -- <runId> dev|test|prod
// Deploys one waiting stage with your own ms sign-in, then resumes the pipeline. Needed while
// Copilot Managed Runtime refuses service principals (microsoft/Copilot-Managed-Runtime issue 67).
import { execSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPipeline } from './shared/azure-devops.mjs';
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
  const bundleRun = Number(run.templateParameters?.rollbackRunId ?? 0) || runId;

  const folder = mkdtempSync(join(tmpdir(), 'rt-deploy-'));
  try {
    writeFileSync(join(folder, 'release.zip'), await pipeline.downloadRelease(bundleRun));
    // Windows' own tar reads zip files; the one in Git Bash does not.
    const tar = process.platform === 'win32' ? '%SystemRoot%\\System32\\tar.exe' : 'bsdtar';
    execSync(`${tar} -xf release.zip`, { cwd: folder });
    const root = join(folder, 'release');
    const { commit } = verifyRelease(root);
    checkStage(stage, readJson(join(project, 'environments', 'stages.json')), readJson(join(root, 'environments', stage, 'ms.config.json')));
    log('info', 'deploying', { stage, commit, runId, bundleRun });

    execSync(`node scripts/use-stage.mjs ${stage}`, { cwd: root, stdio: 'inherit' });
    const ms = join(project, 'node_modules', '.bin', 'ms');
    const output = execSync(`"${ms}" app deploy --non-interactive --json`, { cwd: root, encoding: 'utf8' });
    const result = JSON.parse(output.slice(output.lastIndexOf('\n{') + 1));
    if (!result.success) throw new ReleaseError('DEPLOY_FAILED', `The ${stage} deploy failed`, { stage, commit });

    await pipeline.resume(runId, stage, `Deployed ${commit.slice(0, 7)} to ${stage}`);
    log('info', 'deployed', { stage, commit, url: result.appPlayUri });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
