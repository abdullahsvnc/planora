// AWS clients. Credentials come from AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY,
// which the Function App resolves from Key Vault references at startup.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client } from "@aws-sdk/client-s3";

const region = process.env.AWS_REGION;

export const TABLE = process.env.TABLE_NAME;
export const BUCKET = process.env.FILES_BUCKET;

export const db = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
  marshallOptions: { removeUndefinedValues: true },
});

// Newer SDKs add a CRC32 checksum to every upload by default. In a presigned URL that
// checksum is fixed for an empty body, so browser uploads would fail. Only add it when required.
export const s3 = new S3Client({
  region,
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

export const userKey = (userId) => `USER#${userId}`;

/** Returns every item for one user whose sort key starts with the prefix. */
export async function queryPrefix(userId, prefix) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const page = await db.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
        ExpressionAttributeValues: { ":pk": userKey(userId), ":prefix": prefix },
        ExclusiveStartKey,
      }),
    );
    items.push(...(page.Items ?? []));
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}
