import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { CHART_IMAGES_URL } from "./src/config.ts";

// O browser só consegue ler os píxeis de uma chart se ela vier deste site: o site das charts não envia CORS.
const proxy = {
  "/chart-img": { target: new URL(CHART_IMAGES_URL ?? "http://localhost").origin, changeOrigin: true, rewrite: (path: string) => path.replace(/^\/chart-img/, "/img") },
};

// O endereço é sempre o mesmo: os objetivos, as sessões e a ligação ao maps.db são guardados por endereço.
export default defineConfig({
  plugins: [react()],
  server: { proxy, port: 5174, strictPort: true },
  preview: { proxy, port: 5174, strictPort: true },
  test: { include: ["tests/**/*.test.ts"] },
});
