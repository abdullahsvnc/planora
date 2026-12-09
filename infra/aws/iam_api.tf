# The API runs on Azure Functions, outside AWS, so it cannot use an IAM role.
# It signs in as this IAM user. The access key is stored in Azure Key Vault
# by the Azure stack (it reads the outputs below via terraform_remote_state).
#
# Note: the secret access key is also stored in this stack's Terraform state.
# The state bucket is private, encrypted and versioned.
resource "aws_iam_user" "api" {
  name = "${var.project}-api"
}

resource "aws_iam_user_policy" "api" {
  name = "${var.project}-api"
  user = aws_iam_user.api.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "dynamodb:GetItem",
          "dynamodb:PutItem",
          "dynamodb:UpdateItem",
          "dynamodb:DeleteItem",
          "dynamodb:Query",
        ]
        Resource = aws_dynamodb_table.main.arn
      },
      {
        # Presigned URLs carry the signer's permissions, so the API user
        # needs the object actions it signs for.
        Effect   = "Allow"
        Action   = ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"]
        Resource = "${aws_s3_bucket.files.arn}/users/*"
      },
    ]
  })
}

resource "aws_iam_access_key" "api" {
  user = aws_iam_user.api.name
}
