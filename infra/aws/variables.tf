variable "project" {
  description = "Name prefix for every resource."
  type        = string
  default     = "planora"
}

variable "allowed_origins" {
  description = "Web origins allowed to upload and download files directly from S3 (CORS): local dev server and the Static Web App (swa_url output of infra/azure)."
  type        = list(string)
  default = [
    "http://localhost:5173",
    "https://calm-mushroom-02271190f.8.azurestaticapps.net",
  ]
}

variable "lambda_log_retention_days" {
  description = "How long CloudWatch keeps the Lambda logs."
  type        = number
  default     = 7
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
