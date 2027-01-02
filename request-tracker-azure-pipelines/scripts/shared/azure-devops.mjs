import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { ReleaseError } from './release-error.mjs';
import { findDeployApproval } from './waiting-stage.mjs';

const AZURE_DEVOPS_RESOURCE = '499b84ac-1321-427f-aa17-267ca6975798';

const azToken = () =>
  execSync(`az account get-access-token --resource ${AZURE_DEVOPS_RESOURCE} --query accessToken -o tsv`, {
    encoding: 'utf8',
  }).trim();

/**
 * Opens a small Azure DevOps client.
 * @param {string} configPath environments/pipeline.json.
 * @param {string} [token] Access token. Defaults to the current `az` user's.
 */
export function openPipeline(configPath, token = azToken()) {
  const { organization, project, pipelineId } = JSON.parse(readFileSync(configPath, 'utf8'));

  async function call(method, path, body) {
    const url = path.startsWith('https:') ? path : `${organization}/${project}/_apis/${path}`;
    const response = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    // An expired sign-in answers 203 with a login page instead of an error.
    if (!response.ok || response.status === 203) {
      throw new ReleaseError('AZURE_DEVOPS_FAILED', `Azure DevOps answered ${response.status}`, {
        method,
        path,
      });
    }
    return response;
  }

  return {
    /** The run's details, including the pipeline it belongs to. */
    async getRun(runId) {
      const run = await (await call('GET', `build/builds/${runId}?api-version=7.1`)).json();
      if (run.definition.id !== pipelineId) {
        throw new ReleaseError('WRONG_PIPELINE', `Run ${runId} is not a request-tracker run`, { runId });
      }
      return run;
    },
    /** Every stage, job, task and check in the run. */
    async getTimeline(runId) {
      return (await (await call('GET', `build/builds/${runId}/timeline?api-version=7.1`)).json()).records;
    },
    /** The sealed bundle as a zip. */
    async downloadRelease(runId) {
      const artifact = await (
        await call('GET', `build/builds/${runId}/artifacts?artifactName=release&api-version=7.1`)
      ).json();
      return Buffer.from(await (await call('GET', artifact.resource.downloadUrl)).arrayBuffer());
    },
    /** Pauses and approvals that have been answered, with their comments. */
    async getApproved() {
      const path = 'pipelines/approvals?state=approved&$expand=steps&top=200&api-version=7.1';
      return (await (await call('GET', path)).json()).value;
    },
    /** Adds a status to a commit. Azure DevOps keeps the earlier ones, so this builds up a history. */
    async addCommitStatus(repositoryId, commit, status) {
      await call('POST', `git/repositories/${repositoryId}/commits/${commit}/statuses?api-version=7.1`, status);
    },
    /** Resumes the stage whose pause asks for exactly this deploy. */
    async resume(runId, stage, comment) {
      const pending = await (
        await call('GET', 'pipelines/approvals?state=pending&api-version=7.1')
      ).json();
      const approval = findDeployApproval(pending.value, runId, stage);
      await call('PATCH', 'pipelines/approvals?api-version=7.1', [
        { approvalId: approval.id, status: 'approved', comment },
      ]);
    },
  };
}
