import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ReleaseError } from './release-error.mjs';

const MANIFEST = 'release.json';

/** @returns {Record<string, string>} SHA-256 of every file under `dir`, keyed by relative path. */
function hashFiles(dir) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  return Object.fromEntries(
    files.map((file) => [
      relative(dir, file).split(sep).join('/'),
      createHash('sha256').update(readFileSync(file)).digest('hex'),
    ]),
  );
}

/**
 * Seals a finished build: records its commit and the hash of every file in dist.
 * @param {string} root Project root.
 * @param {string} commit Commit the bundle was built from.
 */
export function sealRelease(root, commit) {
  const files = hashFiles(join(root, 'dist'));
  const release = { commit, files };
  writeFileSync(join(root, MANIFEST), `${JSON.stringify(release, null, 2)}\n`);
  return release;
}

/** @param {string} root @returns {boolean} True when this folder holds a sealed build. */
export function isSealed(root) {
  return existsSync(join(root, MANIFEST));
}

/**
 * Checks that dist is exactly what was sealed, so every stage deploys the same bytes.
 * @param {string} root Project root.
 */
export function verifyRelease(root) {
  const release = JSON.parse(readFileSync(join(root, MANIFEST), 'utf8'));
  const actual = hashFiles(join(root, 'dist'));
  const names = new Set([...Object.keys(release.files), ...Object.keys(actual)]);
  const changed = [...names].filter((name) => release.files[name] !== actual[name]);
  if (changed.length > 0) {
    throw new ReleaseError('BUNDLE_CHANGED', 'dist is not the bundle that was built and tested', {
      commit: release.commit,
      changed,
    });
  }
  return release;
}
