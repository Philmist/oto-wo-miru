import { defineConfig } from "vite";

// base を相対にしておくと、GitHub Pages のサブパスでも Cloudflare Pages のルートでも同じビルドが動く
export default defineConfig({
  base: "./",
  worker: { format: "es" },
  build: { target: "es2022" },
});
