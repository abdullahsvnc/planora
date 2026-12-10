output "resource_group_name" {
  value = azurerm_resource_group.main.name
}

output "swa_name" {
  value = azurerm_static_web_app.web.name
}

output "swa_url" {
  value = "https://${azurerm_static_web_app.web.default_host_name}"
}

# Deployment token for the Static Web App (used by GitHub Actions).
output "swa_api_key" {
  value     = azurerm_static_web_app.web.api_key
  sensitive = true
}

output "function_app_name" {
  value = azurerm_function_app_flex_consumption.api.name
}

output "function_url" {
  value = "https://${azurerm_function_app_flex_consumption.api.default_hostname}"
}

output "key_vault_name" {
  value = azurerm_key_vault.main.name
}

output "entra_client_id" {
  value = azuread_application.planora.client_id
}

output "entra_tenant_id" {
  value = data.azurerm_client_config.current.tenant_id
}

output "entra_api_scope" {
  value = "api://${azuread_application.planora.client_id}/access_as_user"
}

output "github_client_id" {
  description = "Client ID of the GitHub Actions identity (GitHub variable AZURE_CLIENT_ID)."
  value       = azuread_application.github.client_id
}

output "admin_object_id" {
  description = "Object ID of the admin (GitHub variable ADMIN_OBJECT_ID, used by the CI plan)."
  value       = local.admin_object_id
}

output "subscription_id" {
  value = data.azurerm_client_config.current.subscription_id
}
