import { getToken } from "./auth.js";

const BASE = import.meta.env.VITE_API_URL;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** Calls the Planora API with the user's token. Throws Error with the API's message. */
export async function api(path, { method = "GET", body } = {}) {
  const token = await getToken();
  const headers = { Authorization: `Bearer ${token}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `The server answered ${res.status}.`);
  return data;
}

/**
 * Uploads a file in two steps: the API returns a 5-minute S3 link, then the browser
 * sends the file straight to S3. The file never passes through the API.
 */
export async function uploadFile(taskId, file) {
  if (file.size > MAX_FILE_BYTES) throw new Error("Files can be up to 10 MB.");
  if (file.size === 0) throw new Error("This file is empty.");
  const slot = await api(`/tasks/${taskId}/files`, {
    method: "POST",
    body: { fileName: file.name, contentType: file.type || "application/octet-stream", size: file.size },
  });
  const res = await fetch(slot.uploadUrl, { method: "PUT", headers: slot.uploadHeaders, body: file });
  if (!res.ok) throw new Error(`Storage refused the upload (${res.status}).`);
  return slot;
}

/**
 * After an upload, a Lambda function on AWS records the file. This waits until
 * the record appears, so the file shows up in the list.
 */
export async function waitForFile(taskId, fileId, { tries = 10, delayMs = 1500 } = {}) {
  for (let i = 0; i < tries; i++) {
    const files = await api(`/tasks/${taskId}/files`);
    const found = files.find((f) => f.id === fileId);
    if (found) return { found, files };
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return { found: null, files: await api(`/tasks/${taskId}/files`) };
}
