import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkColumns } from '../scripts/shared/columns.mjs';
import { changedLiveFiles } from '../scripts/shared/live-files.mjs';
import { assertLiveChecked, lastDeployedRun, liveComment } from '../scripts/shared/live-record.mjs';
import { sealRelease, verifyRelease } from '../scripts/shared/release.mjs';
import { assertOtherSitesRefused } from '../scripts/shared/site-access.mjs';
import { assertStageWaiting, findDeployApproval } from '../scripts/shared/waiting-stage.mjs';
import { checkStage } from '../scripts/shared/stage.mjs';

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const stages = readJson('environments/stages.json');
const config = (stage: string) => readJson(`environments/${stage}/ms.config.json`);

describe('stage isolation', () => {
  it.each(['dev', 'test', 'prod'])('GIVEN the committed %s config WHEN checked THEN it matches its stage', (stage) => {
    expect(checkStage(stage, stages, config(stage)).siteUrl).toMatch(new RegExp(`/rt-${stage}$`));
  });

  it('GIVEN three stages WHEN compared THEN no app, environment or site is shared', () => {
    for (const field of ['appId', 'environmentId', 'siteUrl'])
      expect(new Set(Object.values<Record<string, string>>(stages).map((s) => s[field])).size).toBe(3);
  });

  it('GIVEN the Test config WHEN used for Prod THEN the release stops', () => {
    expect(() => checkStage('prod', stages, config('test'))).toThrow(
      expect.objectContaining({ code: 'STAGE_MISMATCH' }),
    );
  });

  it('GIVEN Prod IDs with the Test site WHEN checked THEN the release stops', () => {
    const mixed = { ...config('prod'), connectionReferences: config('test').connectionReferences };
    expect(() => checkStage('prod', stages, mixed)).toThrow(expect.objectContaining({ code: 'STAGE_MISMATCH' }));
  });

  it('GIVEN an unknown stage WHEN checked THEN it is refused', () => {
    expect(() => checkStage('uat', stages, config('dev'))).toThrow(expect.objectContaining({ code: 'UNKNOWN_STAGE' }));
  });
});

describe('identity isolation', () => {
  it('GIVEN the Dev identity is refused on Test and Prod WHEN checked THEN the release goes on', () => {
    expect(() => assertOtherSitesRefused('dev', { test: 403, prod: 403 })).not.toThrow();
  });

  it.each([200, 401, 500])('GIVEN Prod answers %i WHEN checked THEN the release stops', (status) => {
    expect(() => assertOtherSitesRefused('dev', { test: 403, prod: status })).toThrow(
      expect.objectContaining({ code: 'STAGE_NOT_ISOLATED' }),
    );
  });
});

describe('sealed bundle', () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'rt-release-'));
    mkdirSync(join(root, 'dist'));
    writeFileSync(join(root, 'dist', 'index.html'), 'built');
    sealRelease(root, 'abc123');
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('GIVEN an untouched bundle WHEN verified THEN it passes with its commit', () => {
    expect(verifyRelease(root).commit).toBe('abc123');
  });

  it.each([
    ['an edited file', 'index.html'],
    ['an extra file', 'extra.js'],
  ])('GIVEN %s WHEN verified THEN the release stops', (_case, name) => {
    writeFileSync(join(root, 'dist', name), 'tampered');
    expect(() => verifyRelease(root)).toThrow(expect.objectContaining({ code: 'BUNDLE_CHANGED' }));
  });
});

describe('list columns', () => {
  const columns = [
    { name: 'Title', text: {} },
    { name: 'Description', text: {} },
    { name: 'Status', choice: {} },
    { name: 'Priority', choice: {} },
    { name: 'AssignedTo', personOrGroup: {} },
  ];

  it('GIVEN every column WHEN checked THEN the release goes on', () => {
    expect(() => checkColumns('test', columns)).not.toThrow();
  });

  it.each([
    ['a missing column', columns.filter((c) => c.name !== 'Priority')],
    ['a column of the wrong type', columns.map((c) => (c.name === 'Priority' ? { name: 'Priority', text: {} } : c))],
  ])('GIVEN %s WHEN checked THEN the release stops', (_case, found) => {
    expect(() => checkColumns('test', found)).toThrow(expect.objectContaining({ code: 'LIST_SCHEMA_MISMATCH' }));
  });
});

describe('deploying a waiting stage', () => {
  const timeline = (state: string) => [
    { id: 's1', type: 'Stage', name: 'Test', identifier: 'test', state: 'inProgress' },
    { id: 'j1', parentId: 's1', type: 'Job', name: 'Deploy from your PC', state: 'inProgress' },
    { id: 't1', parentId: 'j1', type: 'Task', name: 'Wait for the deploy', state },
  ];

  it('GIVEN Test is paused WHEN releasing Test THEN it goes ahead', () => {
    expect(() => assertStageWaiting(timeline('inProgress'), 'test')).not.toThrow();
  });

  it.each([
    ['Prod while only Test is paused', 'inProgress', 'prod'],
    ['Test after it was already deployed', 'completed', 'test'],
  ])('GIVEN %s WHEN releasing THEN it is refused', (_case, state, stage) => {
    expect(() => assertStageWaiting(timeline(state), stage)).toThrow(
      expect.objectContaining({ code: 'STAGE_NOT_WAITING' }),
    );
  });

  it('GIVEN several pending approvals WHEN resuming THEN only this run and stage match', () => {
    const pending = [
      { id: 'prod-gate', instructions: 'Check the Test app first, then approve this commit for Prod.' },
      { id: 'other-run', instructions: 'Run: npm run release -- 41 test' },
      { id: 'mine', instructions: 'Run: npm run release -- 42 test' },
    ];
    expect(findDeployApproval(pending, 42, 'test').id).toBe('mine');
    expect(() => findDeployApproval(pending, 42, 'prod')).toThrow(
      expect.objectContaining({ code: 'PAUSE_NOT_FOUND' }),
    );
  });
});

describe('live files', () => {
  const sealed = { 'index.html': 'aaa', 'assets/app.js': 'bbb' };

  it('GIVEN the live app serves the sealed files WHEN compared THEN nothing is listed', () => {
    expect(changedLiveFiles(sealed, { ...sealed })).toEqual([]);
  });

  it.each([
    ['a different file', { ...sealed, 'assets/app.js': 'ccc' }],
    ['a file that is not served', { ...sealed, 'assets/app.js': 'HTTP 404' }],
    ['a file that was never read', { 'index.html': 'aaa' }],
  ])('GIVEN %s WHEN compared THEN it is listed', (_case, live) => {
    expect(changedLiveFiles(sealed, live)).toEqual(['assets/app.js']);
  });
});

describe('record of the live check', () => {
  const pause = (runId: number, stage: string, comment: string, lastModifiedOn = '2027-01-02T10:00:00Z') => ({
    instructions: `Run: npm run release -- ${runId} ${stage}`,
    lastModifiedOn,
    steps: [{ comment }],
  });
  const checked = (stage: string) => liveComment('abcdef1234', stage);

  it('GIVEN the release command resumed Prod WHEN confirmed THEN the stage passes', () => {
    expect(() => assertLiveChecked([pause(42, 'prod', checked('prod'))], 42, 'prod')).not.toThrow();
  });

  it.each([
    ['a Resume with no comment', pause(42, 'prod', '')],
    ['a deploy without the live check', pause(42, 'prod', 'Deployed abcdef1 to prod')],
    ['another run', pause(41, 'prod', checked('prod'))],
    ['another stage', pause(42, 'test', checked('test'))],
  ])('GIVEN %s WHEN confirmed THEN the stage fails', (_case, approval) => {
    expect(() => assertLiveChecked([approval], 42, 'prod')).toThrow(expect.objectContaining({ code: 'LIVE_NOT_CHECKED' }));
  });

  it('GIVEN a stage was rerun WHEN confirmed THEN only the newest pause counts', () => {
    const bare = (time: string) => pause(42, 'prod', '', time);
    const good = pause(42, 'prod', checked('prod'), '2027-01-02T11:00:00Z');
    expect(() => assertLiveChecked([bare('2027-01-02T10:00:00Z'), good], 42, 'prod')).not.toThrow();
    expect(() => assertLiveChecked([good, bare('2027-01-02T12:00:00Z')], 42, 'prod')).toThrow(
      expect.objectContaining({ code: 'LIVE_NOT_CHECKED' }),
    );
  });

  it('GIVEN several releases WHEN asked for the last one THEN a bare Resume and other stages are skipped', () => {
    const approved = [
      pause(40, 'prod', checked('prod'), '2027-01-01T10:00:00Z'),
      pause(41, 'prod', checked('prod'), '2027-01-02T10:00:00Z'),
      pause(42, 'prod', '', '2027-01-03T10:00:00Z'),
      pause(43, 'dev', checked('dev'), '2027-01-04T10:00:00Z'),
    ];
    expect(lastDeployedRun(approved, 'prod')).toBe(41);
    expect(() => lastDeployedRun(approved, 'test')).toThrow(expect.objectContaining({ code: 'NO_RELEASE_FOUND' }));
  });
});
