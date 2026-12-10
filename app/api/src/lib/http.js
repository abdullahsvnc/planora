import { authenticate } from "./auth.js";
import { HttpError } from "./errors.js";

export function json(status, body) {
  return { status, jsonBody: body, headers: { "Cache-Control": "no-store" } };
}

export function noContent() {
  return { status: 204, headers: { "Cache-Control": "no-store" } };
}

/**
 * Wraps a handler: checks the token first, then turns errors into JSON responses.
 * The handler receives (request, context, user).
 */
export function authed(handler) {
  return async (request, context) => {
    try {
      const user = await authenticate(request);
      return await handler(request, context, user);
    } catch (err) {
      if (err instanceof HttpError) return json(err.status, { error: err.message });
      context.error("Unhandled error", err);
      return json(500, { error: "Internal server error" });
    }
  };
}

/** Reads a JSON object body, or throws 400. */
export async function readBody(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, "Body must be valid JSON");
  }
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Body must be a JSON object");
  }
  return body;
}
