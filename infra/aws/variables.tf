variable "project" {
  description = "Name prefix for every resource."
  type        = string
  default     = "planora"
}

variable "allowed_origins" {
  description = "Web origins allowed to upload and download files directly from S3 (CORS). Add the Static Web App URL here once it exists."
  type        = list(string)
  default     = ["http://localhost:5173"]
}

variable "lambda_log_retention_days" {
  description = "How long CloudWatch keeps the Lambda logs."
  type        = number
  default     = 7
}
