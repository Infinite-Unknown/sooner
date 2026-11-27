import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: { port: 5461, strictPort: true },
  preview: { port: 5462, strictPort: true },
});
