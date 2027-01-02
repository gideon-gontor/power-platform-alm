import { homedir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { changedLiveFiles, readLiveFiles } from './live-files.mjs';
import { log } from './log.mjs';
import { ReleaseError } from './release-error.mjs';

// Holds a Microsoft sign-in, so it stays in the user's own folder and out of the repo.
const PROFILE = join(homedir(), '.request-tracker', 'live-check-browser');
const ATTEMPTS = 4; // A new deploy can take a moment to reach the app's address.
const WAIT_BETWEEN = 10_000;

/**
 * Opens the live app in Edge and stops unless it serves exactly the sealed files.
 * @param {string} stage
 * @param {string} appId
 * @param {{commit: string, files: Record<string, string>}} release release.json of the expected bundle.
 */
export async function checkLiveApp(stage, appId, release) {
  log('info', 'opening_live_app', { stage, note: 'Sign in or allow the connection in the Edge window if it asks.' });
  const browser = await chromium.launchPersistentContext(PROFILE, { channel: 'msedge', headless: false });
  try {
    const page = browser.pages()[0] ?? (await browser.newPage());
    let changed = [];
    for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
      if (attempt > 1) await sleep(WAIT_BETWEEN);
      changed = changedLiveFiles(release.files, await readLiveFiles(page, appId, Object.keys(release.files)));
      if (changed.length === 0) return;
    }
    throw new ReleaseError('LIVE_MISMATCH', `The live ${stage} app is not the sealed bundle`, {
      stage,
      commit: release.commit,
      changed,
    });
  } finally {
    await browser.close();
  }
}
