// One stage's deploy secret: a Key Vault inside its own network security perimeter. The tenant's
// policy closes public access on every vault unless a perimeter secures it. Nothing is admitted by
// default; the pipeline adds its agent's address as the rule "deployer" and removes it afterwards.
@allowed(['dev', 'test', 'prod'])
param stage string

@description('Object ID of this stage\'s service principal.')
param deployerObjectId string

param location string = resourceGroup().location

var keyVaultSecretsUser = '4633458b-17de-408a-b874-0445c86b69e6'
var networkContributor = '4d97b98b-1d4f-4787-a291-c67834d212e7'

resource vault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: 'kv-rt-${stage}-${substring(subscription().subscriptionId, 0, 6)}'
  location: location
  properties: {
    tenantId: subscription().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    softDeleteRetentionInDays: 7
    publicNetworkAccess: 'SecuredByPerimeter'
  }
}

resource perimeter 'Microsoft.Network/networkSecurityPerimeters@2024-07-01' = {
  name: 'nsp-rt-${stage}'
  location: location
  properties: {}
}

resource profile 'Microsoft.Network/networkSecurityPerimeters/profiles@2024-07-01' = {
  parent: perimeter
  name: 'deploy'
  properties: {}
}

resource association 'Microsoft.Network/networkSecurityPerimeters/resourceAssociations@2024-07-01' = {
  parent: perimeter
  name: 'vault'
  properties: {
    accessMode: 'Enforced'
    privateLinkResource: { id: vault.id }
    profile: { id: profile.id }
  }
}

// Each identity can read its own vault and change its own perimeter, and nothing else in Azure.
resource readSecrets 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: vault
  name: guid(vault.id, deployerObjectId, keyVaultSecretsUser)
  properties: {
    principalId: deployerObjectId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUser)
  }
}

resource changePerimeter 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: perimeter
  name: guid(perimeter.id, deployerObjectId, networkContributor)
  properties: {
    principalId: deployerObjectId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', networkContributor)
  }
}

output vaultName string = vault.name
