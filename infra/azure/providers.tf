variable "location" {
  description = "Azure region for all Planora resources."
  type        = string
  default     = "swedencentral"
}

# The subscription ID comes from the ARM_SUBSCRIPTION_ID environment variable
# (locally and in CI), so it is not stored in the repository.
provider "azurerm" {
  features {}
  storage_use_azuread = true
}

provider "azuread" {}
