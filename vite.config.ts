import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/kgtkr-icon/" : "/",
  plugins: [react()],
  server: {
    host: true, // 0.0.0.0 でバインドし、WSL2からWindowsホストへのアクセスを許可
    port: 5173,
  },
}));
