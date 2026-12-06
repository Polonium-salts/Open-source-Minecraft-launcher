import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { chromium108CssCompatPlugin } from "./src/lib/cssCompat.ts";

export default defineConfig({
  output: "static",
  outDir: "./dist",
  publicDir: "./public",
  integrations: [react()],
  devToolbar: {
    enabled: false,
  },
  server: {
    host: "127.0.0.1",
    port: 1420,
  },
  vite: {
    plugins: [tailwindcss(), chromium108CssCompatPlugin()],
    build: {
      target: "chrome108",
      cssTarget: "chrome108",
      sourcemap: false,
      cssCodeSplit: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules")) {
              if (id.includes("react-dom") || id.includes("/react/")) {
                return "vendor-react";
              }
              if (id.includes("sonner")) {
                return "vendor-ui";
              }
              if (id.includes("lucide-react")) {
                return "vendor-icons";
              }
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      watch: {
        ignored: [
          "**/launcher-data/**",
          "**/game-data/**",
          "**/.astro/**",
          "**/src-tauri/**",
          "**/data/**",
          "**/.minecraft/**",
          "**/release/**",
          "**/dist/**",
          "**/docs/**",
        ],
      },
    },
  },
});
