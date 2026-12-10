import { randomUUID } from "node:crypto";
import { app } from "@azure/functions";
import { DeleteCommand, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { TABLE, db, queryPrefix, userKey } from "../lib/aws.js";
import { HttpError } from "../lib/errors.js";
import { authed, json, noContent, readBody } from "../lib/http.js";
import * as v from "../lib/validate.js";

const publicNote = (item) => ({
  id: item.id,
  title: item.title,
  body: item.body,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

function checkNotEmpty(note) {
  if (!note.title && !note.body) throw new HttpError(400, "A note needs a title or a body");
}

app.http("notes", {
  route: "notes",
  methods: ["GET", "POST"],
  authLevel: "anonymous",
  handler: authed(async (request, _context, user) => {
    if (request.method === "GET") {
      const notes = await queryPrefix(user.id, "NOTE#");
      return json(200, notes.map(publicNote));
    }

    const body = await readBody(request);
    const now = new Date().toISOString();
    const item = {
      pk: userKey(user.id),
      sk: "",
      type: "note",
      id: randomUUID(),
      title: v.text(body.title ?? "", "title", { max: 200 }),
      body: v.text(body.body ?? "", "body", { max: 10000 }),
      createdAt: now,
      updatedAt: now,
    };
    item.sk = `NOTE#${item.id}`;
    checkNotEmpty(item);
    await db.send(new PutCommand({ TableName: TABLE, Item: item }));
    return json(201, publicNote(item));
  }),
});

app.http("noteItem", {
  route: "notes/{id}",
  methods: ["PATCH", "DELETE"],
  authLevel: "anonymous",
  handler: authed(async (request, _context, user) => {
    const noteId = v.id(request.params.id, "note");
    const key = { pk: userKey(user.id), sk: `NOTE#${noteId}` };
    const { Item: item } = await db.send(new GetCommand({ TableName: TABLE, Key: key }));
    if (!item) throw new HttpError(404, "Unknown note");

    if (request.method === "DELETE") {
      await db.send(new DeleteCommand({ TableName: TABLE, Key: key }));
      return noContent();
    }

    const body = await readBody(request);
    if ("title" in body) item.title = v.text(body.title, "title", { max: 200 });
    if ("body" in body) item.body = v.text(body.body, "body", { max: 10000 });
    checkNotEmpty(item);
    item.updatedAt = new Date().toISOString();
    try {
      await db.send(
        new PutCommand({ TableName: TABLE, Item: item, ConditionExpression: "attribute_exists(sk)" }),
      );
    } catch (err) {
      if (err.name === "ConditionalCheckFailedException") throw new HttpError(404, "Unknown note");
      throw err;
    }
    return json(200, publicNote(item));
  }),
});
