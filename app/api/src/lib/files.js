// File records and S3 objects. The browser uploads straight to S3 with a presigned URL;
// the file-processor Lambda then writes the FILE# record (see app/lambda/handler.py).
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { BUCKET, TABLE, db, queryPrefix, s3, userKey } from "./aws.js";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_TASK = 20;
export const URL_TTL_SECONDS = 300;

// Only these types are shown inline in the browser. Everything else downloads.
export const INLINE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

export function publicFile(item) {
  return {
    id: item.fileId,
    taskId: item.taskId,
    fileName: item.fileName,
    size: Number(item.size ?? 0),
    contentType: item.contentType,
    isImage: INLINE_TYPES.includes(item.contentType),
    uploadedAt: item.uploadedAt,
  };
}

export const listTaskFiles = (userId, taskId) => queryPrefix(userId, `FILE#${taskId}#`);

/** Deletes the S3 object first, then its record, so a failure never leaves a hidden object. */
export async function deleteFile(userId, item) {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: item.s3Key }));
  await db.send(new DeleteCommand({ TableName: TABLE, Key: { pk: userKey(userId), sk: item.sk } }));
}

/** Keeps letters, digits and a few safe signs; caps the length but keeps the extension. */
export function safeFileName(name) {
  let clean = name
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}._\- ()]+/gu, "_")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");
  if (clean.length > 120) {
    const dot = clean.lastIndexOf(".");
    const ext = dot > 0 && clean.length - dot <= 10 ? clean.slice(dot) : "";
    clean = clean.slice(0, 120 - ext.length) + ext;
  }
  return clean || "file";
}
