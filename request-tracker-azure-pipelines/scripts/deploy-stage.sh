#!/usr/bin/env bash
# Usage: deploy-stage.sh dev|test|prod. Runs inside AzureCLI@2, signed in as sp-rt-<stage>.
# Runs after the bundle, list and config checks. Reads the deploy secret, then deploys.
set -euo pipefail
stage="$1"
subscription="$(az account show --query id -o tsv)"
vault="kv-rt-${stage}-${subscription:0:6}"

trap 'bash scripts/azure/perimeter.sh close "$stage"' EXIT
bash scripts/azure/perimeter.sh open "$stage"
secret=""
for attempt in {1..24}; do
  secret="$(az keyvault secret show --vault-name "$vault" --name cmr-client-secret --query value -o tsv 2>/dev/null)" && break
  sleep 8
done
[[ -n "$secret" ]] || { echo "Could not read the deploy secret from $vault" >&2; exit 1; }
echo "##vso[task.setsecret]${secret}"

export MS_CLI_USE_SP_AUTH=true MS_CLI_CLOUD_INSTANCE=public
export MS_CLI_SP_CLIENT_ID="$servicePrincipalId" MS_CLI_SP_TENANT_ID="$tenantId" MS_CLI_SP_CLIENT_SECRET="$secret"
npx --no-install ms app deploy --non-interactive --json
