import { defineConfig } from "vite";

export default defineConfig({
  server: {
    // Must match the redirect URI registered in Entra ID (http://localhost:5173/).
    port: 5173,
    strictPort: true,
  },
});
