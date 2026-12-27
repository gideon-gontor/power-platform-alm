// `npm run build`. The ms CLI also calls this on every deploy. Normally it compiles the app; when
// release.json is present the bundle is already built and tested, so it only checks the hashes.
import { execSync } from 'node:child_process';
import { isSealed, verifyRelease } from './shared/release.mjs';
import { log, runScript } from './shared/log.mjs';

await runScript(() => {
  const root = process.cwd();
  if (isSealed(root)) {
    const release = verifyRelease(root);
    log('info', 'sealed_bundle_verified', { commit: release.commit });
    return;
  }
  execSync('npx tsc -b && npx vite build', { stdio: 'inherit' });
});
