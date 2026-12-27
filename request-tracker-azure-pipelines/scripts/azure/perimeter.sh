#!/usr/bin/env bash
# Usage: perimeter.sh open|close dev|test|prod
# Lets this machine's public address through one stage's perimeter, or takes it out again.
set -euo pipefail
action="$1" stage="$2"
subscription="$(az account show --query id -o tsv | tr -d '\r')"
rule="https://management.azure.com/subscriptions/${subscription}/resourceGroups/rg-request-tracker-cicd/providers/Microsoft.Network/networkSecurityPerimeters/nsp-rt-${stage}/profiles/deploy/accessRules/deployer?api-version=2024-07-01"

case "$action" in
  open)
    ip="$(curl -fsS --max-time 20 https://api.ipify.org)"
    [[ "$ip" =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || { echo "Could not read this machine's public address" >&2; exit 1; }
    az rest --method put --url "$rule" --output none \
      --body "{\"properties\":{\"direction\":\"Inbound\",\"addressPrefixes\":[\"${ip}/32\"]}}"
    echo "Perimeter nsp-rt-${stage} open for this machine"
    ;;
  close)
    az rest --method delete --url "$rule" --output none
    echo "Perimeter nsp-rt-${stage} closed"
    ;;
  *) echo "Use open or close" >&2; exit 2 ;;
esac
