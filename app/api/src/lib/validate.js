// Input checks. Each function returns a clean value or throws HttpError 400.
import { HttpError } from "./errors.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function id(value, name = "id") {
  // Ids are UUIDs we generate. Checking them also keeps "#" and "/" out of keys.
  if (typeof value !== "string" || !UUID.test(value)) throw new HttpError(404, `Unknown ${name}`);
  return value.toLowerCase();
}

export function text(value, field, { min = 0, max }) {
  if (typeof value !== "string") throw new HttpError(400, `${field} must be a string`);
  const clean = value.trim();
  if (clean.length < min) throw new HttpError(400, `${field} is required`);
  if (clean.length > max) throw new HttpError(400, `${field} must be at most ${max} characters`);
  return clean;
}

/** YYYY-MM-DD or null. */
export function date(value, field) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpError(400, `${field} must be YYYY-MM-DD`);
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, `${field} is not a valid date`);
  }
  return value;
}

export function oneOf(value, field, options) {
  if (!options.includes(value)) throw new HttpError(400, `${field} must be one of: ${options.join(", ")}`);
  return value;
}

export function bool(value, field) {
  if (typeof value !== "boolean") throw new HttpError(400, `${field} must be true or false`);
  return value;
}
