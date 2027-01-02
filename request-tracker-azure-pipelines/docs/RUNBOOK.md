# Request Tracker: release runbook

**One step is manual.** Copilot Managed Runtime refuses to deploy for a service principal: `uploadBuild` answers 403, "requires a valid user-delegated credential". It's [issue 67](https://github.com/microsoft/Copilot-Managed-Runtime/issues/67) in Microsoft's repo, open with no reply from Microsoft on 2 January 2027. So the pipeline builds, checks and approves, then waits while a person runs one command per stage.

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

You need Node 24, `npm ci`, Microsoft Edge, an `az login` that can reach Azure DevOps, and `ms` signed in as someone who can deploy the three apps.

1. Merge a pull request to `main`. The pipeline starts, builds, and pauses at Dev.
2. Pull `main`, then run `npm run release -- <run ID> dev`. The run ID is `buildId` in the run's address, and the pause shows the full command. An Edge window opens the live app and the command compares its files with the bundle. The first time, sign in there and allow the SharePoint connection if it asks; you have five minutes. You should see `"event":"live_files_match"`, then `"event":"resumed"`, and the pipeline moves on.
3. Open the Dev app and check the change.
4. Run the same command with `test`, then check the Test app.
5. In Azure DevOps, open the run and select **Review > Approve** for Prod.
6. Run the command with `prod`, then check the Prod app.

The command refuses a stage that isn't waiting, so Prod can't go before its approval. A pause times out after 24 hours and fails the stage.

If the command stops with `LIVE_MISMATCH` or `LIVE_APP_NOT_OPEN`, the new files are already deployed but the stage stays paused. Fix the cause and run the same command again.

Don't press **Resume** in Azure DevOps. The stage then fails with `LIVE_NOT_CHECKED`. To recover, rerun all jobs in that stage and use the command.

## Check what's live

```bash
npm run check-live -- prod
```

This compares the live app with the bundle of its last release and doesn't touch the app. It's how you find a deploy someone made straight from the `ms` CLI. To compare with a particular run, add its ID to the end. Nothing runs this on a schedule, because it needs a signed-in person.

The app's gateway only answers requests from Microsoft's player in a signed-in browser, so the check opens the real app in Edge. That window has its own browser profile in `.request-tracker/live-check-browser` in your user folder. It holds your sign-in, and Edge can copy your browsing history into it, so keep it private. Delete the folder to sign out.

### Read the result from another tool

Each check adds a status to the released commit in Azure DevOps. The context is `request-tracker-live/<stage>`, and it links to the run.

| State | Meaning |
|---|---|
| `succeeded` | Every live file matches the bundle |
| `failed` | The app serves different files, and the description names them |
| `error` | The check couldn't finish, for example because nobody signed in |

```
GET https://dev.azure.com/your-organization/your-project/_apis/git/repositories/request-tracker/commits/<commit>/statuses?api-version=7.1
```

The reader needs a token that can read code in this repo. Look at `creationDate`, because a status only describes the moment it was made. Earlier ones are kept. A missing status means nobody has run `check-live` on that commit: `npm run release` records its own check as the comment on the pause. If the check passes but the status can't be saved, the command fails with `AZURE_DEVOPS_FAILED`.

Anyone who can add a commit status to this repo can write one by hand, so treat it as a record, not proof.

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
| Live app serves different files from the bundle | `LIVE_MISMATCH` |
| Stage was resumed without the live check | `LIVE_NOT_CHECKED` |

The Prod approval and the main-branch rule are set on `sc-rt-prod` in Azure DevOps, so editing the YAML doesn't remove them.

**What this doesn't stop.** Anyone whose `ms` sign-in can deploy to Prod can still do it straight from the CLI, around the pipeline. `npm run check-live` shows it afterwards, if someone runs it. Someone can also resume a stage by hand and type the comment the pipeline looks for. Keep both kinds of access to the people who release.

## Create or rotate the deploy secrets

The secrets last 90 days. Nothing uses them while a person deploys, but they need to be valid before the switch below. Sign in with `az` as someone who owns the app registrations, can change the perimeters and has Key Vault Secrets Officer on the vaults. Then run this for each stage:

```bash
bash scripts/azure/rotate-secret.sh dev
```

It opens that vault's perimeter to your public address, stores a new 90-day secret, removes the old one and closes the perimeter.

## Go fully automatic when issue 67 is fixed

1. Update `@microsoft/cmr-cli` in a pull request.
2. In `azure-pipelines.yml`, change `deployAs: person` to `deployAs: servicePrincipal`.
3. Release to Dev and Test before approving Prod. The live check isn't part of this path, because a service principal can't open the app in a browser. Run `npm run check-live` after each stage. This path has never completed a deploy; it has only got as far as the 403.

## Before using this for real

- Use two people for Prod. In my demo, one account requested and approved every release.
- Give Prod its own build agent. Mine was a shared self-hosted machine.
