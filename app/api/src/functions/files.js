import { randomUUID } from "node:crypto";
import { app } from "@azure/functions";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { BUCKET, TABLE, db, s3, userKey } from "../lib/aws.js";
import { HttpError } from "../lib/errors.js";
import {
  INLINE_TYPES,
  MAX_FILE_BYTES,
  MAX_FILES_PER_TASK,
  URL_TTL_SECONDS,
  deleteFile,
  listTaskFiles,
  publicFile,
  safeFileName,
} from "../lib/files.js";
import { authed, json, noContent, readBody } from "../lib/http.js";
import * as v from "../lib/validate.js";
import { getTask } from "../lib/tasks.js";

const CONTENT_TYPE = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,63}$/i;

app.http("taskFiles", {
  route: "tasks/{id}/files",
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  handler: authed(async (request, _context, user) => {
    const taskId = v.id(request.params.id, "task");
    await getTask(user.id, taskId);
    const existing = await listTaskFiles(user.id, taskId);

    if (request.method === "GET") return json(200, existing.map(publicFile));

    // Step 1 of an upload: return a short-lived URL. The browser then PUTs the file to S3.
    const body = await readBody(request);
    const fileName = safeFileName(v.text(body.fileName, "fileName", { min: 1, max: 255 }));
    const contentType = typeof body.contentType === "string" && CONTENT_TYPE.test(body.contentType)
      ? body.contentType.toLowerCase()
      : "application/octet-stream";
    const size = body.size;
    if (!Number.isInteger(size) || size < 1 || size > MAX_FILE_BYTES) {
      throw new HttpError(400, `size must be between 1 byte and ${MAX_FILE_BYTES / 1024 / 1024} MB`);
    }
    if (existing.length >= MAX_FILES_PER_TASK) {
      throw new HttpError(409, `A task can have at most ${MAX_FILES_PER_TASK} files`);
    }

    const fileId = randomUUID();
    const key = `users/${user.id}/${taskId}/${fileId}/${fileName}`;
    // Content-Type and Content-Length are signed: S3 rejects an upload with another type or size.
    const uploadUrl = await getSignedUrl(
      s3,
      new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType, ContentLength: size }),
      { expiresIn: URL_TTL_SECONDS, signableHeaders: new Set(["content-type", "content-length"]) },
    );
    return json(201, {
      id: fileId,
      fileName,
      uploadUrl,
      uploadHeaders: { "Content-Type": contentType },
      expiresIn: URL_TTL_SECONDS,
    });
  }),
});

app.http("taskFile", {
  route: "tasks/{id}/files/{fileId}",
  methods: ["GET", "DELETE"],
  authLevel: "anonymous",
  handler: authed(async (request, _context, user) => {
    const taskId = v.id(request.params.id, "task");
    const fileId = v.id(request.params.fileId, "file");
    const { Item: item } = await db.send(
      new GetCommand({ TableName: TABLE, Key: { pk: userKey(user.id), sk: `FILE#${taskId}#${fileId}` } }),
    );
    if (!item) throw new HttpError(404, "Unknown file");

    if (request.method === "DELETE") {
      await deleteFile(user.id, item);
      return noContent();
    }

    // A short-lived download link. Safe image types open inline; the rest download.
    const inline = INLINE_TYPES.includes(item.contentType) && request.query.get("download") !== "1";
    const disposition = `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(item.fileName)}`;
    const url = await getSignedUrl(
      s3,
      new GetObjectCommand({
        Bucket: BUCKET,
        Key: item.s3Key,
        ResponseContentDisposition: disposition,
        ResponseContentType: inline ? item.contentType : "application/octet-stream",
      }),
      { expiresIn: URL_TTL_SECONDS },
    );
    return json(200, { url, expiresIn: URL_TTL_SECONDS, file: publicFile(item) });
  }),
});
