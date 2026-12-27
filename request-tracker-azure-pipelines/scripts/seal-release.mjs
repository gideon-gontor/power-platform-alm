// Usage: node scripts/seal-release.mjs <commit>. Runs once per release, right after the build.
import { sealRelease } from './shared/release.mjs';
import { ReleaseError } from './shared/release-error.mjs';
import { log, runScript } from './shared/log.mjs';

await runScript(() => {
  const commit = process.argv[2];
  if (!commit) throw new ReleaseError('COMMIT_MISSING', 'Pass the commit the bundle was built from');
  const release = sealRelease(process.cwd(), commit);
  log('info', 'release_sealed', { commit, files: Object.keys(release.files).length });
});
