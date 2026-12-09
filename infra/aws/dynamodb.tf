# One table holds tasks, notes and file records (single-table design).
#   pk = USER#{userId}
#   sk = TASK#{id} | NOTE#{id} | FILE#{taskId}#{fileId}
# A single Query on pk returns everything a user owns.
resource "aws_dynamodb_table" "main" {
  name         = var.project
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }

  attribute {
    name = "sk"
    type = "S"
  }
}
