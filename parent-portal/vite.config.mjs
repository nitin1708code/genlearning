import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
export default defineConfig({
  root: "client",
  envDir: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5183, strictPort: true },
  build: {
    outDir: "../dist", emptyOutDir: true,
    rollupOptions: { output: { manualChunks(id) {
      if(id.includes("node_modules/@supabase/")) return "supabase";
    } } }
  }
});
