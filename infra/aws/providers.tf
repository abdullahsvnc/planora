variable "aws_region" {
  description = "AWS region for all Planora resources."
  type        = string
  default     = "eu-north-1"
}

provider "aws" {
  region = var.aws_region

  # Every resource gets these tags, so cost reports can filter by project.
  default_tags {
    tags = {
      project    = "planora"
      managed_by = "terraform"
    }
  }
}
