import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { TABLE, db, userKey } from "./aws.js";
import { HttpError } from "./errors.js";

/** Returns the user's task record, or throws 404. */
export async function getTask(userId, taskId) {
  const { Item } = await db.send(
    new GetCommand({ TableName: TABLE, Key: { pk: userKey(userId), sk: `TASK#${taskId}` } }),
  );
  if (!Item) throw new HttpError(404, "Unknown task");
  return Item;
}
