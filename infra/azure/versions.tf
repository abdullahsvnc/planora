terraform {
  required_version = ">= 1.10"

  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 4.0"
    }
    azuread = {
      source  = "hashicorp/azuread"
      version = "~> 3.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.0"
    }
    time = {
      source  = "hashicorp/time"
      version = "~> 0.13"
    }
  }

  # Remote state in the storage account created by infra/bootstrap/bootstrap.ps1.
  # Entra ID auth only: shared access keys are disabled on that account.
  backend "azurerm" {
    resource_group_name  = "planora-tfstate-rg"
    storage_account_name = "planoratfstate4gh1it"
    container_name       = "tfstate"
    key                  = "planora/azure.tfstate"
    use_azuread_auth     = true
  }
}
