import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

// Forge Nitro stack: TanStack Start on Nitro, Vercel preset for preview and production builds.
export default defineConfig(({ command, isPreview }) => ({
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
