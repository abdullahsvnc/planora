output "region" {
  value = var.aws_region
}

output "files_bucket_name" {
  value = aws_s3_bucket.files.bucket
}

output "table_name" {
  value = aws_dynamodb_table.main.name
}

output "file_processor_function_name" {
  value = aws_lambda_function.file_processor.function_name
}

output "api_access_key_id" {
  value = aws_iam_access_key.api.id
}

output "api_secret_access_key" {
  value     = aws_iam_access_key.api.secret
  sensitive = true
}

output "github_role_arn" {
  description = "Role for GitHub Actions (GitHub variable AWS_ROLE_ARN)."
  value       = aws_iam_role.github.arn
}
