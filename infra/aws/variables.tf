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

variable "github_repo" {
  description = "GitHub repository (owner/name) whose workflows may sign in to AWS."
  type        = string
  default     = "abdullahsvnc/planora"
}
