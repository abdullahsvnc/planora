data "archive_file" "file_processor" {
  type        = "zip"
  source_file = "${path.module}/../../app/lambda/handler.py"
  output_path = "${path.module}/build/file_processor.zip"
  # A fixed file mode makes the zip identical on Windows and Linux, so a CI plan on Linux
  # shows no false Lambda update after a local apply on Windows.
  output_file_mode = "0644"
}

resource "aws_iam_role" "file_processor" {
  name = "${var.project}-file-processor"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

# Least privilege: write its own logs, read uploaded files, add file records.
resource "aws_iam_role_policy" "file_processor" {
  name = "${var.project}-file-processor"
  role = aws_iam_role.file_processor.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.file_processor.arn}:*"
      },
      {
        Effect   = "Allow"
        Action   = "s3:GetObject"
        Resource = "${aws_s3_bucket.files.arn}/users/*"
      },
      {
        Effect   = "Allow"
        Action   = "dynamodb:PutItem"
        Resource = aws_dynamodb_table.main.arn
      },
    ]
  })
}

resource "aws_cloudwatch_log_group" "file_processor" {
  name              = "/aws/lambda/${var.project}-file-processor"
  retention_in_days = var.lambda_log_retention_days
}

resource "aws_lambda_function" "file_processor" {
  function_name    = "${var.project}-file-processor"
  role             = aws_iam_role.file_processor.arn
  runtime          = "python3.13"
  handler          = "handler.handler"
  filename         = data.archive_file.file_processor.output_path
  source_code_hash = data.archive_file.file_processor.output_base64sha256
  timeout          = 10
  memory_size      = 128

  environment {
    variables = {
      TABLE_NAME = aws_dynamodb_table.main.name
    }
  }

  depends_on = [aws_cloudwatch_log_group.file_processor]
}

# Lets S3 (only this bucket, only this account) invoke the function.
resource "aws_lambda_permission" "allow_s3" {
  statement_id   = "AllowS3Invoke"
  action         = "lambda:InvokeFunction"
  function_name  = aws_lambda_function.file_processor.function_name
  principal      = "s3.amazonaws.com"
  source_arn     = aws_s3_bucket.files.arn
  source_account = data.aws_caller_identity.current.account_id
}
