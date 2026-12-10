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

variable "github_subject_prefix" {
  # GitHub puts this prefix in the "sub" claim of its OIDC tokens. This repository uses the
  # immutable form: owner and repository IDs next to the names. A deleted and re-created repository
  # with the same name gets a new ID, so it cannot use this identity.
  # Check with: gh api repos/OWNER/REPO/actions/oidc/customization/sub
  description = "Start of the OIDC subject claim for this repository (sub_claim_prefix)."
  type        = string
  default     = "repo:abdullahsvnc@198938860/planora@1490399482"
}

variable "admin_object_id" {
  # Locally this stays empty and the signed-in user is used. The CI plan runs as the
  # pipeline identity, so it passes the admin's ID; otherwise plan would show false changes.
  description = "Entra object ID of the admin who runs terraform apply. Empty: the signed-in identity."
  type        = string
  default     = null
}
