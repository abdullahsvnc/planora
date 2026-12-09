# The backend API: Azure Functions on the Flex Consumption plan (pay per use, scales to zero).
resource "azurerm_service_plan" "api" {
  name                = "${var.project}-api-plan"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  os_type             = "Linux"
  sku_name            = "FC1"
  tags                = local.tags
}

resource "azurerm_function_app_flex_consumption" "api" {
  name                = "${var.project}-api-${local.suffix}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  service_plan_id     = azurerm_service_plan.api.id

  runtime_name           = "node"
  runtime_version        = "24"
  instance_memory_in_mb  = 2048
  maximum_instance_count = var.function_max_instances

  # The app reads its deployment package with its own managed identity, not a storage key.
  storage_container_type      = "blobContainer"
  storage_container_endpoint  = "${azurerm_storage_account.func.primary_blob_endpoint}${azurerm_storage_container.deployments.name}"
  storage_authentication_type = "SystemAssignedIdentity"

  https_only = true
  # Deployments use Entra ID (GitHub OIDC), so publishing with a username and password stays off.
  webdeploy_publish_basic_authentication_enabled = false

  identity {
    type = "SystemAssigned"
  }

  site_config {
    application_insights_connection_string = azurerm_application_insights.main.connection_string

    cors {
      allowed_origins     = [var.local_dev_origin, "https://${azurerm_static_web_app.web.default_host_name}"]
      support_credentials = false
    }
  }

  app_settings = {
    # Host storage by managed identity (shared keys are disabled on the account).
    # On every create or update the provider (azurerm 4.81) writes a connection string with an
    # empty key into AzureWebJobsStorage. That setting wins over __accountName and the host
    # cannot start. Setting it to "" on every apply fixes it (tested 10 Dec 2026). Side effect:
    # each plan shows this one setting as a change, because the provider stores "" as null.
    AzureWebJobsStorage              = ""
    AzureWebJobsStorage__accountName = azurerm_storage_account.func.name

    AWS_REGION   = data.terraform_remote_state.aws.outputs.region
    FILES_BUCKET = data.terraform_remote_state.aws.outputs.files_bucket_name
    TABLE_NAME   = data.terraform_remote_state.aws.outputs.table_name

    # Key Vault references: the platform reads the secret with the app's identity at runtime.
    # The secret values never appear in app settings, code or the repository.
    AWS_ACCESS_KEY_ID     = "@Microsoft.KeyVault(SecretUri=${azurerm_key_vault_secret.aws_access_key_id.versionless_id})"
    AWS_SECRET_ACCESS_KEY = "@Microsoft.KeyVault(SecretUri=${azurerm_key_vault_secret.aws_secret_access_key.versionless_id})"

    # Used by the API to validate the sign-in tokens it receives.
    ENTRA_TENANT_ID = data.azurerm_client_config.current.tenant_id
    ENTRA_CLIENT_ID = azuread_application.planora.client_id
  }

  tags = local.tags
}

# The app's identity may read and write its own deployment storage.
resource "azurerm_role_assignment" "func_storage" {
  scope                = azurerm_storage_account.func.id
  role_definition_name = "Storage Blob Data Owner"
  principal_id         = azurerm_function_app_flex_consumption.api.identity[0].principal_id
}
