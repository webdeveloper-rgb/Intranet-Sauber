/**
 * Configuracion de compilacion y proxy de desarrollo Vite hacia el backend PHP.
 */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import previewDemo from "./dev/preview/server";

// Para desarrollar: arranca PHP (php -S localhost:8000 en la raíz del repo),
// inicia sesión en http://localhost:8000/login.php y luego `npm run dev`.
const PHP = process.env.PHP_URL || "http://localhost:8000";

export default defineConfig(({ mode, command }) => ({
  // Los recursos se sirven desde build/, incluso si la intranet esta en una subcarpeta.
  base: "./",
  plugins: [
    react(),
    ...(mode === "demo" && command === "serve" ? [previewDemo()] : []),
  ],
  publicDir: false,
  server: {
    proxy: {
      "/api.php": { target: PHP, changeOrigin: true },
      "/login.php": { target: PHP, changeOrigin: true },
    },
  },
  build: {
    // El resultado se genera en build/, que SÍ se guarda en Git (el servidor no compila)
    outDir: "../build",
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      input: "src/main.jsx",
      output: {
        entryFileNames: "app.js",
        assetFileNames: (asset) =>
          asset.name?.endsWith(".css")
            ? "app[extname]"
            : "assets/[name]-[hash][extname]",
        manualChunks(id) {
          if (
            id.includes("node_modules/react") ||
            id.includes("node_modules\\react") ||
            id.includes("node_modules/scheduler") ||
            id.includes("node_modules\\scheduler")
          )
            return "react-vendor";
        },
      },
    },
  },
}));
