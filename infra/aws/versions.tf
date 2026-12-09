terraform {
  # 1.10+ is needed for S3 native state locking (use_lockfile).
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    # Zips the Lambda source in app/lambda for upload.
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.0"
    }
  }

  # Remote state in the S3 bucket created by infra/bootstrap/bootstrap.ps1.
  # Credentials come from the environment: AWS_PROFILE locally, OIDC in CI.
  backend "s3" {
    bucket       = "planora-tfstate-589362963402"
    key          = "planora/aws.tfstate"
    region       = "eu-north-1"
    encrypt      = true
    use_lockfile = true
  }
}
