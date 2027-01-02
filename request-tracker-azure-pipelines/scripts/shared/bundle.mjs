import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** The run whose bundle a run deploys: itself, or the older run it rolls back to. */
export const bundleRunOf = (run) => Number(run.templateParameters?.rollbackRunId ?? 0) || run.id;

/**
 * Downloads a run's sealed bundle to a temporary folder, hands it over, then removes it.
 * @template T
 * @param {{downloadRelease: (runId: number) => Promise<Buffer>}} pipeline
 * @param {number} bundleRun
 * @param {(root: string) => T | Promise<T>} use
 * @returns {Promise<T>}
 */
export async function withBundle(pipeline, bundleRun, use) {
  const folder = mkdtempSync(join(tmpdir(), 'rt-deploy-'));
  try {
    writeFileSync(join(folder, 'release.zip'), await pipeline.downloadRelease(bundleRun));
    // Windows' own tar reads zip files; the one in Git Bash does not.
    const tar = process.platform === 'win32' ? '%SystemRoot%\\System32\\tar.exe' : 'bsdtar';
    execSync(`${tar} -xf release.zip`, { cwd: folder });
    return await use(join(folder, 'release'));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
