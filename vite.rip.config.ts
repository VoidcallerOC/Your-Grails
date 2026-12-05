import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

/**
 * Local-only rip preview (preview/rip). Separate from the app build: `vite build` and the Vercel deploy never see it.
 * Serves the app's public/ so the approved pack artwork loads from the same paths as in the app.
 */
export default defineConfig({
  root: fileURLToPath(new URL("./preview/rip/", import.meta.url)),
  publicDir: fileURLToPath(new URL("./public/", import.meta.url)),
  resolve: { alias: { "@/": fileURLToPath(new URL("./src/", import.meta.url)) } },
  server: { host: "127.0.0.1", port: 8090, strictPort: true },
});
