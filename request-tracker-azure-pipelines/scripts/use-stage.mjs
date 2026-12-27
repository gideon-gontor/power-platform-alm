// Usage: node scripts/use-stage.mjs dev|test|prod. Checks the stage's config, then makes it the
// active ms.config.json, which is the file the ms CLI reads.
import { copyFileSync, readFileSync } from 'node:fs';
import { checkStage } from './shared/stage.mjs';
import { log, runScript } from './shared/log.mjs';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

await runScript(() => {
  const stage = process.argv[2] ?? '';
  const stages = readJson('environments/stages.json');
  const configPath = `environments/${stage}/ms.config.json`;
  const target = checkStage(stage, stages, stage in stages ? readJson(configPath) : {});
  copyFileSync(configPath, 'ms.config.json');
  log('info', 'stage_selected', { stage, ...target });
});
