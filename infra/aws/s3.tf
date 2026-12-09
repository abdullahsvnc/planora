data "aws_caller_identity" "current" {}

# Private bucket for task attachments. Browsers reach it only through
# short-lived presigned URLs that the Azure API creates.
resource "aws_s3_bucket" "files" {
  bucket = "${var.project}-files-${data.aws_caller_identity.current.account_id}"

  # Course project: let `terraform destroy` remove the bucket with its files.
  force_destroy = true
}

resource "aws_s3_bucket_public_access_block" "files" {
  bucket = aws_s3_bucket.files.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "files" {
  bucket = aws_s3_bucket.files.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# The browser uploads (PUT) and downloads (GET) straight to S3,
# so S3 must accept requests from the web app's origin.
resource "aws_s3_bucket_cors_configuration" "files" {
  bucket = aws_s3_bucket.files.id

  cors_rule {
    allowed_methods = ["PUT", "GET"]
    allowed_origins = var.allowed_origins
    allowed_headers = ["*"]
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }
}

# Every new file under users/ triggers the file-processor Lambda.
resource "aws_s3_bucket_notification" "files" {
  bucket = aws_s3_bucket.files.id

  lambda_function {
    lambda_function_arn = aws_lambda_function.file_processor.arn
    events              = ["s3:ObjectCreated:*"]
    filter_prefix       = "users/"
  }

  depends_on = [aws_lambda_permission.allow_s3]
}
