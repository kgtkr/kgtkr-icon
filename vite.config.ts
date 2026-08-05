import { resolve } from "path";
import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: true, // 0.0.0.0 でバインドし、WSL2からWindowsホストへのアクセスを許可
    port: 5173,
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        icon: resolve(__dirname, "icon.html"),
        textures: resolve(__dirname, "textures.html"),
      },
    },
  },
});
