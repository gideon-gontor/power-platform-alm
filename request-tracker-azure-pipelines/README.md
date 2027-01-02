# Request Tracker: Dev, Test and Prod with Azure Pipelines

An Azure DevOps pipeline for a Copilot Managed Runtime app. It builds once, seals the bundle with hashes and sends the same files to three separate apps. Each app has its own Power Platform environment, SharePoint site and service principal. Prod waits for an approval.

The [article](https://gontor.co.uk/blog/copilot-managed-runtime-cicd-azure-devops/) explains the design and shows it running. I ran this pipeline on 23 December 2026 with ms CLI 1.2.1, and again on 2 January 2027 after adding the check on the live files. The IDs and addresses in `environments` are placeholders, because mine only work in my demo tenant.

**One step is manual.** On that date Copilot Managed Runtime refused to deploy for a service principal, with a 403 ([issue 67](https://github.com/microsoft/Copilot-Managed-Runtime/issues/67)). So the pipeline pauses at each stage while a person runs one command. The fully automatic path is included, but it has never finished a deploy.

## What you need

- Three Power Platform environments with Dataverse, and an admin who can change their settings
- An Azure DevOps project with a Linux build agent. The YAML uses the `Default` pool.
- An Azure subscription, for the key vaults
- Someone who can register apps in Microsoft Entra ID and grant admin consent
- Node.js 24, Microsoft Edge, the Azure CLI, and the ms CLI signed in as someone who can deploy the three apps

## Set it up

The scripts and the YAML expect the names below. If you change one, search the folder for it.

1. Copy this folder into its own Azure Repos repository. `azure-pipelines.yml` has to sit at the root.

2. Create three SharePoint sites called `rt-dev`, `rt-test` and `rt-prod`. Give each one a **Requests** list with these columns:

   | Column | Type | Choices |
   |---|---|---|
   | Description | Multiple lines of text | |
   | Status | Choice | New, In progress, Done (default New) |
   | Priority | Choice | Low, Medium, High (default Medium) |
   | AssignedTo | Person | |

3. In the Power Platform admin center, go to **Copilot > Settings > Managed apps** and turn on **External artifacts in managed apps** for the three environments.

4. Create one app per environment, each in a new folder outside this one, and connect it to its own site:

   ```powershell
   ms app create ./rt-dev --display-name "Request Tracker (Dev)" --environment-id <dev-environment-id> --repo none
   cd rt-dev
   ms app add data-source --connector sharepointonline --as table --dataset https://<tenant>.sharepoint.com/sites/rt-dev --table Requests --use-sso
   ```

5. Copy each app's `ms.config.json` to `environments/dev`, `environments/test` or `environments/prod`. Put the same app ID, environment ID and site address in `environments/stages.json`. Copy the Dev app's `generated` folder over the one here.

6. Register three service principals: `sp-rt-dev`, `sp-rt-test` and `sp-rt-prod`. Add each one to its own environment, once with each role:

   ```powershell
   pac admin assign-user --environment <dev-environment-id> --user <app-id> --role "System Administrator" --application-user
   pac admin assign-user --environment <dev-environment-id> --user <app-id> --role "System Customizer" --application-user
   ```

7. Give each service principal the Microsoft Graph application permission `Sites.Selected`, then grant it read access to its own site only. The pipeline stops if it can read either of the other two.

8. Create a resource group called `rg-request-tracker-cicd` and deploy one vault per stage. This also gives each service principal the Azure access its service connection needs.

   ```powershell
   az deployment group create --resource-group rg-request-tracker-cicd --template-file infra/stage-vault.bicep --parameters stage=dev deployerObjectId=<object-id-of-sp-rt-dev>
   ```

   Use the object ID of the service principal (under Enterprise applications). The app registration has a different one.

9. In Azure DevOps, create the service connections `sc-rt-dev`, `sc-rt-test` and `sc-rt-prod` with workload identity federation, one for each service principal.

10. On `sc-rt-prod`, open **Approvals and checks**. Add an approval, and a branch control check that only allows `refs/heads/main`.

11. Create the pipeline from `azure-pipelines.yml`. Its ID is `definitionId` in the pipeline's address. Put that, your organization and your project in `environments/pipeline.json`.

12. Add a build validation policy to `main`, so changes only get in through a pull request that passes.

Then follow [docs/RUNBOOK.md](docs/RUNBOOK.md) to release, roll back and rotate secrets.

## Try the checks first

These work straight after cloning, with the placeholders still in place:

```powershell
npm ci
npm run lint
npm test
npm run build
```

The tests cover the parts that stop a bad release: mixed-up stage configs, a changed bundle, a missing list column, a deploy before its approval, live files that differ from the bundle and a stage resumed by hand.

## Where things are

- `azure-pipelines.yml` builds and seals the bundle. `azure-pipelines/deploy-stage.yml` is one stage, used three times.
- `environments` has one app config per stage, and `stages.json` with what each stage is meant to use.
- `scripts/release.mjs` deploys a waiting stage from your PC, compares the live app's files with the bundle and resumes the pipeline.
- `scripts/confirm-live.mjs` runs in the pipeline after each pause and fails a stage that was resumed by hand.
- `scripts/check-live.mjs` compares a live app with its last release whenever you run it. It finds a deploy made straight from the CLI.
- `scripts/shared` holds the checks.
- `infra` and `scripts/azure` are the vaults and their secrets. Only the automatic path reads the secrets.
- `src` is the app, the same one as in [power-platform-samples](https://github.com/gideon-gontor/power-platform-samples/tree/main/request-tracker) plus a count of high priority requests.

## Licence

[MIT](../LICENSE). The project template and the files in `generated` come from Microsoft, also under MIT: see [LICENSE-MICROSOFT.txt](LICENSE-MICROSOFT.txt).
