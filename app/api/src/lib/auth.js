// Validates the Entra ID access token sent by the web app.
//
// The app registration accepts work/school accounts from any tenant and personal
// Microsoft accounts, so the issuer depends on the tenant in the token (tid).
// Personal accounts always use tid 9188040d-6c67-4c5b-b112-36a304b66dad.
import { createRemoteJWKSet, decodeJwt, jwtVerify } from "jose";
import { HttpError } from "./errors.js";

// Microsoft's signing keys for all tenants. jose caches them and refetches on key rotation.
const jwks = createRemoteJWKSet(
  new URL("https://login.microsoftonline.com/common/discovery/v2.0/keys"),
);

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// sub is used inside DynamoDB keys and S3 object keys, so it must be plain.
const SAFE_SUB = /^[A-Za-z0-9_-]{1,128}$/;
const REQUIRED_SCOPE = "access_as_user";

/**
 * Returns the signed-in user, or throws HttpError 401/403.
 * @returns {Promise<{id: string, name?: string, username?: string}>}
 */
export async function authenticate(request) {
  const clientId = process.env.ENTRA_CLIENT_ID;
  if (!clientId) throw new Error("ENTRA_CLIENT_ID is not set");

  const match = /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "");
  if (!match) throw new HttpError(401, "Missing bearer token");
  const token = match[1];

  // Read the tenant id before verification only to build the expected issuer.
  // jwtVerify then checks the signature, issuer, audience and expiry.
  let tid;
  try {
    tid = decodeJwt(token).tid;
  } catch {
    throw new HttpError(401, "Malformed token");
  }
  if (typeof tid !== "string" || !GUID.test(tid)) throw new HttpError(401, "Invalid token");

  let payload;
  try {
    ({ payload } = await jwtVerify(token, jwks, {
      issuer: `https://login.microsoftonline.com/${tid}/v2.0`,
      audience: clientId,
      algorithms: ["RS256"],
      clockTolerance: 60,
    }));
  } catch (err) {
    // jose errors (bad signature, expired, wrong audience...) mean a bad token.
    // Anything else, such as the key endpoint timing out, is our problem: 500.
    if (typeof err?.code === "string" && err.code.startsWith("ERR_J") && err.code !== "ERR_JWKS_TIMEOUT") {
      throw new HttpError(401, "Invalid token");
    }
    throw err;
  }

  // Only v2 access tokens issued to our own web app (azp) for our scope are accepted.
  // An ID token has the same audience but no scp claim, so the scope check rejects it.
  if (payload.ver !== "2.0" || payload.azp !== clientId) throw new HttpError(401, "Invalid token");
  const scopes = typeof payload.scp === "string" ? payload.scp.split(" ") : [];
  if (!scopes.includes(REQUIRED_SCOPE)) throw new HttpError(403, "Missing required scope");
  if (typeof payload.sub !== "string" || !SAFE_SUB.test(payload.sub)) throw new HttpError(401, "Invalid token");

  return {
    id: payload.sub,
    name: typeof payload.name === "string" ? payload.name : undefined,
    username: typeof payload.preferred_username === "string" ? payload.preferred_username : undefined,
  };
}
