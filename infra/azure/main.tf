data "azurerm_client_config" "current" {}

# Key Vault, storage and Function App names must be unique across all of Azure.
# A short random suffix avoids collisions; it stays the same between runs (kept in state).
resource "random_string" "suffix" {
  length  = 5
  upper   = false
  special = false
}

locals {
  suffix = random_string.suffix.result
  tags = {
    project    = var.project
    managed_by = "terraform"
  }
}

resource "azurerm_resource_group" "main" {
  name     = "${var.project}-rg"
  location = var.location
  tags     = local.tags
}

locals {
  # Owner of the app registrations and writer of Key Vault secrets.
  admin_object_id = coalesce(var.admin_object_id, data.azurerm_client_config.current.object_id)
}
