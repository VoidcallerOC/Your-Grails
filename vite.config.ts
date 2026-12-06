import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

// Preview-only tools (the /preview/reveal fixture page) exist in local builds and in Vercel *preview* builds only.
// Fail-closed: on Vercel, anything but an explicit VERCEL_ENV=preview (production, or the variable missing) leaves them out.
const previewTools = process.env.VERCEL ? process.env.VERCEL_ENV === "preview" : true;

// Forge Nitro stack: TanStack Start on Nitro, Vercel preset for preview and production builds.
export default defineConfig(({ command, isPreview }) => ({
  define: { __PREVIEW_TOOLS__: JSON.stringify(previewTools) },
  server: { host: "0.0.0.0", port: 8080, strictPort: true },
  preview: { host: "127.0.0.1", port: 8081, strictPort: true },
  resolve: { tsconfigPaths: true },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    ...(command === "build" || isPreview ? [nitro({ preset: "vercel" })] : []),
    viteReact(),
  ],
  // Vitest does not apply resolve.tsconfigPaths; mirror tsconfig's "@/*" so component tests can import app modules.
  test: { include: ["src/**/*.test.ts"], environment: "node", alias: { "@/": new URL("./src/", import.meta.url).pathname } },
}));
