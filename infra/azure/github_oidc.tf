# Identity for GitHub Actions. GitHub signs in with a short-lived OIDC token, so the repository
# stores no password or key. Only this repository's main branch and its pull requests can use it.
#
# Least privilege: the pipeline deploys code and runs `terraform plan`. It cannot change
# infrastructure, roles or app registrations; `terraform apply` stays with the admin.

locals {
  github_subjects = {
    main         = "${var.github_subject_prefix}:ref:refs/heads/main"
    pull-request = "${var.github_subject_prefix}:pull_request"
  }

  # Resource ID of the container that holds this stack's state (see the backend in versions.tf).
  tfstate_container_id = "/subscriptions/${data.azurerm_client_config.current.subscription_id}/resourceGroups/planora-tfstate-rg/providers/Microsoft.Storage/storageAccounts/planoratfstate4gh1it/blobServices/default/containers/tfstate"
}

# Microsoft Graph, to grant the pipeline read access to app registrations.
data "azuread_service_principal" "msgraph" {
  client_id = "00000003-0000-0000-c000-000000000000"
}

resource "azuread_application" "github" {
  display_name = "planora-github"
  owners       = [local.admin_object_id]

  # Application.Read.All: `terraform plan` reads the Planora app registration.
  required_resource_access {
    resource_app_id = data.azuread_service_principal.msgraph.client_id
    resource_access {
      id   = data.azuread_service_principal.msgraph.app_role_ids["Application.Read.All"]
      type = "Role"
    }
  }
}

resource "azuread_service_principal" "github" {
  client_id = azuread_application.github.client_id
  owners    = [local.admin_object_id]
}

# Admin consent for the Graph permission above.
resource "azuread_app_role_assignment" "github_graph_read" {
  app_role_id         = data.azuread_service_principal.msgraph.app_role_ids["Application.Read.All"]
  principal_object_id = azuread_service_principal.github.object_id
  resource_object_id  = data.azuread_service_principal.msgraph.object_id
}

# Trust GitHub's tokens for these subjects only.
resource "azuread_application_federated_identity_credential" "github" {
  for_each       = local.github_subjects
  application_id = azuread_application.github.id
  display_name   = "github-${each.key}"
  audiences      = ["api://AzureADTokenExchange"]
  issuer         = "https://token.actions.githubusercontent.com"
  subject        = each.value
}

# Read every resource in the group (plan).
resource "azurerm_role_assignment" "github_reader" {
  scope                = azurerm_resource_group.main.id
  role_definition_name = "Reader"
  principal_id         = azuread_service_principal.github.object_id
}

# Deploy the API package. Also lets plan read the app settings.
resource "azurerm_role_assignment" "github_func" {
  scope                = azurerm_function_app_flex_consumption.api.id
  role_definition_name = "Website Contributor"
  principal_id         = azuread_service_principal.github.object_id
}

# Read the site's deployment token at run time, so GitHub stores no token.
resource "azurerm_role_assignment" "github_swa" {
  scope                = azurerm_static_web_app.web.id
  role_definition_name = "Contributor"
  principal_id         = azuread_service_principal.github.object_id
}

# Plan compares the secrets in Key Vault with the state.
resource "azurerm_role_assignment" "github_kv" {
  scope                = azurerm_key_vault.main.id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azuread_service_principal.github.object_id
}

# Read the state file. Plan runs with -lock=false, so no write access is needed.
resource "azurerm_role_assignment" "github_tfstate" {
  scope                = local.tfstate_container_id
  role_definition_name = "Storage Blob Data Reader"
  principal_id         = azuread_service_principal.github.object_id
}

# Plan also reads the role assignment above, which needs read access on that scope.
resource "azurerm_role_assignment" "github_tfstate_reader" {
  scope                = local.tfstate_container_id
  role_definition_name = "Reader"
  principal_id         = azuread_service_principal.github.object_id
}
