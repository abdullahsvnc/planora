# Identity for GitHub Actions. GitHub signs in with a short-lived OIDC token, so the repository
# stores no access key. Only this repository's main branch and its pull requests can use it.
#
# Least privilege: the pipeline only runs `terraform plan` here. It reads the settings of
# Planora's resources and the state file. It cannot read, list or change user files or table
# items (no s3:GetObject on the files bucket, no dynamodb:GetItem/Query/Scan).

locals {
  account_id     = data.aws_caller_identity.current.account_id
  tfstate_bucket = "planora-tfstate-${local.account_id}"
}

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "github" {
  name                 = "${var.project}-github"
  max_session_duration = 3600

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Federated = aws_iam_openid_connect_provider.github.arn }
      Action    = "sts:AssumeRoleWithWebIdentity"
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = [
            "${var.github_subject_prefix}:ref:refs/heads/main",
            "${var.github_subject_prefix}:pull_request",
          ]
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "github_plan" {
  name = "${var.project}-github-plan"
  role = aws_iam_role.github.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ReadState"
        Effect   = "Allow"
        Action   = "s3:GetObject"
        Resource = "arn:aws:s3:::${local.tfstate_bucket}/planora/*"
      },
      {
        Sid      = "ListState"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = "arn:aws:s3:::${local.tfstate_bucket}"
      },
      {
        # Bucket-level settings only: object actions need an object ARN (bucket/*), not given here.
        # ListBucket is needed because Terraform checks the bucket exists with HeadBucket.
        Sid      = "ReadFilesBucketSettings"
        Effect   = "Allow"
        Action   = ["s3:GetBucket*", "s3:GetEncryptionConfiguration", "s3:GetLifecycleConfiguration", "s3:GetAccelerateConfiguration", "s3:GetReplicationConfiguration", "s3:ListBucket"]
        Resource = aws_s3_bucket.files.arn
      },
      {
        Sid      = "ReadTableSettings"
        Effect   = "Allow"
        Action   = ["dynamodb:DescribeTable", "dynamodb:DescribeContinuousBackups", "dynamodb:DescribeTimeToLive", "dynamodb:ListTagsOfResource", "dynamodb:GetResourcePolicy"]
        Resource = aws_dynamodb_table.main.arn
      },
      {
        Sid      = "ReadLambda"
        Effect   = "Allow"
        Action   = ["lambda:GetFunction", "lambda:GetFunctionConfiguration", "lambda:GetFunctionCodeSigningConfig", "lambda:GetPolicy", "lambda:ListVersionsByFunction", "lambda:ListTags", "lambda:GetFunctionRecursionConfig", "lambda:GetRuntimeManagementConfig"]
        Resource = aws_lambda_function.file_processor.arn
      },
      {
        Sid    = "ReadIam"
        Effect = "Allow"
        Action = ["iam:Get*", "iam:List*"]
        Resource = [
          "arn:aws:iam::${local.account_id}:user/${var.project}-*",
          "arn:aws:iam::${local.account_id}:role/${var.project}-*",
          aws_iam_openid_connect_provider.github.arn,
        ]
      },
      {
        Sid      = "ReadLogGroups"
        Effect   = "Allow"
        Action   = ["logs:DescribeLogGroups", "logs:ListTagsForResource"]
        Resource = "arn:aws:logs:${var.aws_region}:${local.account_id}:log-group:*"
      },
    ]
  })
}
