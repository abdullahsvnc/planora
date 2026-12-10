variable "project" {
  description = "Short name used in resource names and tags."
  type        = string
  default     = "planora"
}

variable "swa_location" {
  # SWA is not offered in swedencentral, and westeurope refused new Free Trial customers
  # (RequestDisallowedByAzure, Dec 2026). Static content is served from a global edge network,
  # so the region has little effect on page load speed.
  description = "Region for the Static Web App."
  type        = string
  default     = "eastus2"
}

variable "local_dev_origin" {
  description = "Origin of the local Vite dev server (CORS and sign-in redirect)."
  type        = string
  default     = "http://localhost:5173"
}

variable "function_max_instances" {
  description = "Upper limit for Flex Consumption scale-out. Kept low to cap cost."
  type        = number
  default     = 40
}

variable "github_repo" {
  description = "GitHub repository (owner/name) whose workflows may sign in to Azure."
  type        = string
  default     = "abdullahsvnc/planora"
}

variable "admin_object_id" {
  # Locally this stays empty and the signed-in user is used. The CI plan runs as the
  # pipeline identity, so it passes the admin's ID; otherwise plan would show false changes.
  description = "Entra object ID of the admin who runs terraform apply. Empty: the signed-in identity."
  type        = string
  default     = null
}
