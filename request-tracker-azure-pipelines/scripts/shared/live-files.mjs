import { createHash } from 'node:crypto';
import { ReleaseError } from './release-error.mjs';

const APP_START_TIMEOUT = 300_000; // Long enough for a first sign-in and the connection prompt.
const FILE_TIMEOUT = 30_000;

/** The frame that runs the app's own code, inside Microsoft's player. */
async function findAppFrame(page, appId) {
  const host = `apps-${appId.replaceAll('-', '')}.`;
  const deadline = Date.now() + APP_START_TIMEOUT;
  while (Date.now() < deadline) {
    const frame = page.frames().find((candidate) => {
      if (!URL.canParse(candidate.url())) return false;
      const url = new URL(candidate.url());
      return url.hostname.startsWith(host) && url.searchParams.has('ms_runtimeSessionId');
    });
    if (frame) return frame;
    await page.waitForTimeout(500);
  }
  throw new ReleaseError('LIVE_APP_NOT_OPEN', 'The live app did not open in the browser', { appId });
}

/**
 * Opens the live app and hashes the files it serves. The app's gateway only answers the player's own
 * requests, so each file is asked for from inside the app. The bytes are read from the browser's
 * network layer, where code in the page can't change them.
 * @param {import('playwright-core').Page} page A page signed in as someone who can open the app.
 * @param {string} appId
 * @param {string[]} names Paths to read, as listed in release.json.
 * @returns {Promise<Record<string, string>>} SHA-256 per file, or "HTTP <status>" for one that isn't served.
 */
export async function readLiveFiles(page, appId, names) {
  await page.goto(`https://play.managedapps.cloud.microsoft/apps/${appId}`, { waitUntil: 'domcontentloaded' });
  const frame = await findAppFrame(page, appId);
  const origin = new URL(frame.url()).origin;
  const check = `live-check=${Date.now()}`; // Keeps cached copies out of the answer.
  const live = {};
  for (const name of names) {
    const url = `${origin}/${name}?${check}`;
    const [response] = await Promise.all([
      page.waitForResponse((candidate) => candidate.url() === url, { timeout: FILE_TIMEOUT }),
      frame.evaluate((address) => fetch(address, { cache: 'no-store' }).then((r) => r.arrayBuffer()).then(() => undefined), url),
    ]);
    live[name] = response.ok()
      ? createHash('sha256').update(await response.body()).digest('hex')
      : `HTTP ${response.status()}`;
  }
  return live;
}

/**
 * Lists the sealed files the live app serves differently. A file added on the side can't be listed from
 * outside, but the app can't load one without a change to index.html or a script, and those are compared.
 * @param {Record<string, string>} sealed Hashes from release.json.
 * @param {Record<string, string>} live Hashes from readLiveFiles.
 */
export function changedLiveFiles(sealed, live) {
  return Object.keys(sealed).filter((name) => sealed[name] !== live[name]);
}
