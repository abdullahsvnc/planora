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
