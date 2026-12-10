import { randomUUID } from "node:crypto";
import { app } from "@azure/functions";
import { DeleteCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { TABLE, db, queryPrefix, userKey } from "../lib/aws.js";
import { HttpError } from "../lib/errors.js";
import { deleteFile, listTaskFiles, publicFile } from "../lib/files.js";
import { authed, json, noContent, readBody } from "../lib/http.js";
import { getTask } from "../lib/tasks.js";
import * as v from "../lib/validate.js";

const PRIORITIES = ["low", "medium", "high"];

function publicTask(item, files = []) {
  return {
    id: item.id,
    title: item.title,
    dueDate: item.dueDate ?? null,
    priority: item.priority,
    done: item.done,
    createdAt: item.createdAt,
    completedAt: item.completedAt ?? null,
    files,
  };
}

app.http("tasks", {
  route: "tasks",
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  handler: authed(async (request, _context, user) => {
    if (request.method === "GET") {
      // Two queries: all tasks, then all files, grouped under their task.
      const [tasks, files] = await Promise.all([
        queryPrefix(user.id, "TASK#"),
        queryPrefix(user.id, "FILE#"),
      ]);
      const byTask = new Map();
      for (const f of files) {
        if (!byTask.has(f.taskId)) byTask.set(f.taskId, []);
        byTask.get(f.taskId).push(publicFile(f));
      }
      return json(200, tasks.map((t) => publicTask(t, byTask.get(t.id) ?? [])));
    }

    const body = await readBody(request);
    const item = {
      pk: userKey(user.id),
      sk: "",
      type: "task",
      id: randomUUID(),
      title: v.text(body.title, "title", { min: 1, max: 200 }),
      dueDate: v.date(body.dueDate, "dueDate"),
      priority: v.oneOf(body.priority ?? "medium", "priority", PRIORITIES),
      done: false,
      createdAt: new Date().toISOString(),
    };
    item.sk = `TASK#${item.id}`;
    await db.send(new PutCommand({ TableName: TABLE, Item: item }));
    return json(201, publicTask(item));
  }),
});

app.http("taskItem", {
  route: "tasks/{id}",
  methods: ["PATCH", "DELETE"],
  authLevel: "anonymous",
  handler: authed(async (request, _context, user) => {
    const taskId = v.id(request.params.id, "task");
    const item = await getTask(user.id, taskId);

    if (request.method === "DELETE") {
      // Remove the task's files (S3 objects and records) before the task itself.
      for (const file of await listTaskFiles(user.id, taskId)) await deleteFile(user.id, file);
      await db.send(new DeleteCommand({ TableName: TABLE, Key: { pk: item.pk, sk: item.sk } }));
      return noContent();
    }

    const body = await readBody(request);
    if ("title" in body) item.title = v.text(body.title, "title", { min: 1, max: 200 });
    if ("dueDate" in body) item.dueDate = v.date(body.dueDate, "dueDate");
    if ("priority" in body) item.priority = v.oneOf(body.priority, "priority", PRIORITIES);
    if ("done" in body) {
      const done = v.bool(body.done, "done");
      if (done && !item.done) item.completedAt = new Date().toISOString();
      if (!done) delete item.completedAt;
      item.done = done;
    }
    // The condition stops a PATCH from re-creating a task deleted in the meantime.
    try {
      await db.send(
        new PutCommand({ TableName: TABLE, Item: item, ConditionExpression: "attribute_exists(sk)" }),
      );
    } catch (err) {
      if (err.name === "ConditionalCheckFailedException") throw new HttpError(404, "Unknown task");
      throw err;
    }
    const files = (await listTaskFiles(user.id, taskId)).map(publicFile);
    return json(200, publicTask(item, files));
  }),
});
