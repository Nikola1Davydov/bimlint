import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// GitHub Pages serves the page under /bimlint/; BASE overrides it (e.g. "/" locally or in a WebView).
export default defineConfig({
  base: process.env.BASE ?? "/bimlint/",
  plugins: [react()],
  worker: { format: "es" },
  // The built-in profiles are the YAML files of the repository (examples/, packages/cli).
  server: { fs: { allow: ["../.."] } },
  build: { target: "es2022", chunkSizeWarningLimit: 6000 },
});
