// Usage: GRAPH_TOKEN=... node scripts/check-list.mjs dev|test|prod
// Stops a release when the stage's Requests list is missing a column the app reads or writes, or when
// the stage's identity can read another stage's site.
import { readFileSync } from 'node:fs';
import { checkColumns } from './shared/columns.mjs';
import { ReleaseError } from './shared/release-error.mjs';
import { log, runScript } from './shared/log.mjs';
import { assertOtherSitesRefused } from './shared/site-access.mjs';

const readColumns = (siteUrl) => {
  const { host, pathname } = new URL(siteUrl);
  return fetch(`https://graph.microsoft.com/v1.0/sites/${host}:${pathname}:/lists/Requests/columns`, {
    headers: { Authorization: `Bearer ${process.env.GRAPH_TOKEN ?? ''}` },
    signal: AbortSignal.timeout(20_000),
  });
};

await runScript(async () => {
  const stage = process.argv[2] ?? '';
  const stages = JSON.parse(readFileSync('environments/stages.json', 'utf8'));
  const target = stages[stage];
  if (!target) throw new ReleaseError('UNKNOWN_STAGE', `There is no stage called "${stage}"`);
  const response = await readColumns(target.siteUrl);
  if (!response.ok) {
    throw new ReleaseError('LIST_UNREADABLE', `Could not read the ${stage} Requests list`, {
      status: response.status,
      siteUrl: target.siteUrl,
    });
  }
  checkColumns(stage, (await response.json()).value);
  log('info', 'list_checked', { stage, siteUrl: target.siteUrl });

  const others = Object.keys(stages).filter((name) => name !== stage);
  const statuses = await Promise.all(
    others.map(async (name) => [name, (await readColumns(stages[name].siteUrl)).status]),
  );
  assertOtherSitesRefused(stage, Object.fromEntries(statuses));
  log('info', 'other_sites_refused', { stage, refusedOn: others });
});
