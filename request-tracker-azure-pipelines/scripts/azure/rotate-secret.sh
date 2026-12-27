#!/usr/bin/env bash
# Usage: rotate-secret.sh dev|test|prod
# Owner task. Makes a new 90-day secret for the stage's service principal, stores it in the stage's
# vault without printing it, then removes the older ones.
set -euo pipefail
stage="$1"
here="$(cd "$(dirname "$0")" && pwd)"
subscription="$(az account show --query id -o tsv | tr -d '\r')"
vault="kv-rt-${stage}-${subscription:0:6}"
app="$(az ad app list --filter "displayName eq 'sp-rt-${stage}'" --query '[0].appId' -o tsv | tr -d '\r')"
expires="$(date -u -d '+90 days' +%Y-%m-%dT%H:%M:%SZ)"
before="$(az ad app credential list --id "$app" --query '[].keyId' -o tsv | tr -d '\r')"

"$here/perimeter.sh" open "$stage"
trap '"$here/perimeter.sh" close "$stage"' EXIT
# The rule takes a minute or two to apply. Prove the vault is reachable before making a secret.
for attempt in {1..24}; do
  az keyvault secret list --vault-name "$vault" --output none 2>/dev/null && break
  [[ "$attempt" == 24 ]] && { echo "Vault $vault is not reachable" >&2; exit 1; }
  sleep 8
done
value="$(az ad app credential reset --id "$app" --append --display-name cmr-cli --end-date "$expires" --query password -o tsv 2>/dev/null | tr -d '\r')"
az keyvault secret set --vault-name "$vault" --name cmr-client-secret --value="$value" --expires "$expires" --output none
unset value
for key in $before; do az ad app credential delete --id "$app" --key-id "$key"; done
echo "Secret for sp-rt-${stage} stored in ${vault}, expires ${expires}"
