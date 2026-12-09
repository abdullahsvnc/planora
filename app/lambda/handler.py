"""Planora file processor.

Runs when a file lands in the S3 bucket under users/. It reads the file's
metadata and writes a record to DynamoDB so the app can list the file
under its task.

Object key layout: users/{userId}/{taskId}/{fileId}/{fileName}
"""

import logging
import os
from datetime import datetime, timezone
from urllib.parse import unquote_plus

import boto3

logger = logging.getLogger()
logger.setLevel(logging.INFO)

s3 = boto3.client("s3")
table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])

IMAGE_TYPES = ("image/",)


def handler(event, context):
    processed = 0
    for record in event.get("Records", []):
        bucket = record["s3"]["bucket"]["name"]
        # S3 URL-encodes keys in events (spaces become "+").
        key = unquote_plus(record["s3"]["object"]["key"])

        parts = key.split("/", 4)
        if len(parts) != 5 or parts[0] != "users" or not all(parts[1:]):
            logger.warning("Skipping object with unexpected key: %s", key)
            continue
        _, user_id, task_id, file_id, file_name = parts

        head = s3.head_object(Bucket=bucket, Key=key)
        content_type = head.get("ContentType", "application/octet-stream")

        table.put_item(
            Item={
                "pk": f"USER#{user_id}",
                "sk": f"FILE#{task_id}#{file_id}",
                "type": "file",
                "taskId": task_id,
                "fileId": file_id,
                "fileName": file_name,
                "size": head.get("ContentLength", 0),
                "contentType": content_type,
                "isImage": content_type.startswith(IMAGE_TYPES),
                "s3Key": key,
                "uploadedAt": datetime.now(timezone.utc).isoformat(),
            }
        )
        logger.info("Recorded file %s for user %s", key, user_id)
        processed += 1

    return {"processed": processed}
