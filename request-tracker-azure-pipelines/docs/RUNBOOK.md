# Request Tracker: release runbook

**One step is manual.** Copilot Managed Runtime refuses to deploy for a service principal: `uploadBuild` answers 403, "requires a valid user-delegated credential". It's [issue 67](https://github.com/microsoft/Copilot-Managed-Runtime/issues/67) in Microsoft's repo, open with no reply from Microsoft on 23 December 2026. So the pipeline builds, checks and approves, then waits while a person runs one command per stage.

## What each stage has

| | Dev | Test | Prod |
|---|---|---|---|
| App | Request Tracker (Dev) | Request Tracker (Test) | Request Tracker |
| Site | `/sites/rt-dev` | `/sites/rt-test` | `/sites/rt-prod` |
| Service principal | `sp-rt-dev` | `sp-rt-test` | `sp-rt-prod` |
| Service connection | `sc-rt-dev` | `sc-rt-test` | `sc-rt-prod` |
| Vault | `kv-rt-dev-<id>` | `kv-rt-test-<id>` | `kv-rt-prod-<id>` |

`<id>` is the first six characters of your subscription ID. App and environment IDs are in `environments/stages.json`. Each service principal is an administrator of its own environment only, and can read its own site only.

## Release

You need Node 24, `npm ci`, an `az login` that can reach Azure DevOps, and `ms` signed in as someone who can deploy the three apps.

1. Merge a pull request to `main`. The pipeline starts, builds, and pauses at Dev.
2. Pull `main`, then run `npm run release -- <run ID> dev`. The run ID is `buildId` in the run's address, and the pause shows the full command. You should see `"event":"deployed"`, and the pipeline moves on.
3. Open the Dev app and check the change.
4. Run the same command with `test`, then check the Test app.
5. In Azure DevOps, open the run and select **Review > Approve** for Prod.
6. Run the command with `prod`, then check the Prod app.

The command refuses a stage that isn't waiting, so Prod can't go before its approval. A pause times out after 24 hours and fails the stage.

## Roll back

1. Find the run ID of the last good release.
2. In Azure DevOps, select **Run pipeline**, enter that ID in **Roll back to run ID**, and run it from `main`.
3. Release Dev, Test and Prod as above. Prod needs an approval again.

This puts back the app only. SharePoint data and list columns stay as they are. `main` still has the newer code, so revert it there too, or the next release brings it back.

A rollback also uses the scripts stored in the old bundle, so a check you added later won't run. The pipeline's retention settings decide how far back you can go.

## What stops a bad release

| Check | Error code |
|---|---|
| Bundle files differ from the ones that were built | `BUNDLE_CHANGED` |
| Stage config has another stage's app, environment or site | `STAGE_MISMATCH` |
| Stage's identity isn't refused on another stage's site | `STAGE_NOT_ISOLATED` |
| Stage isn't waiting for a deploy | `STAGE_NOT_WAITING` |

The Prod approval and the main-branch rule are set on `sc-rt-prod` in Azure DevOps, so editing the YAML doesn't remove them.

**What this doesn't stop.** Anyone whose `ms` sign-in can deploy to Prod can still do it straight from the CLI, around the pipeline. Keep that access to the people who release.

## Create or rotate the deploy secrets

The secrets last 90 days. Nothing uses them while a person deploys, but they need to be valid before the switch below. Sign in with `az` as someone who owns the app registrations, can change the perimeters and has Key Vault Secrets Officer on the vaults. Then run this for each stage:

```bash
bash scripts/azure/rotate-secret.sh dev
```

It opens that vault's perimeter to your public address, stores a new 90-day secret, removes the old one and closes the perimeter.

## Go fully automatic when issue 67 is fixed

1. Update `@microsoft/cmr-cli` in a pull request.
2. In `azure-pipelines.yml`, change `deployAs: person` to `deployAs: servicePrincipal`.
3. Release to Dev and Test before approving Prod. This path has never completed a deploy; it has only got as far as the 403.

## Before using this for real

- Use two people for Prod. In my demo, one account requested and approved every release.
- Give Prod its own build agent. Mine was a shared self-hosted machine.
