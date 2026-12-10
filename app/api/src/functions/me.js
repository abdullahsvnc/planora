import { app } from "@azure/functions";
import { authed, json } from "../lib/http.js";

// Liveness check without auth (used by deploy smoke tests).
app.http("health", {
  route: "health",
  methods: ["GET"],
  authLevel: "anonymous",
  handler: async () => json(200, { status: "ok" }),
});

app.http("me", {
  route: "me",
  methods: ["GET"],
  authLevel: "anonymous", // the token is checked in code (authed)
  handler: authed(async (_request, _context, user) => json(200, user)),
});
