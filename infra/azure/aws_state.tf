# Reads the outputs of the AWS stack (bucket, table, API access key) from its remote state.
# Needs AWS credentials: AWS_PROFILE locally, OIDC role credentials in CI.
data "terraform_remote_state" "aws" {
  backend = "s3"
  config = {
    bucket = "planora-tfstate-589362963402"
    key    = "planora/aws.tfstate"
    region = "eu-north-1"
  }
}
