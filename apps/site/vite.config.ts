import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  server: { port: 3000, strictPort: true },
  // An export brings its own copies of the assets it uses; dev uploads and demo files stay out.
  publicDir: process.env.SITE_EXPORT ? false : "public",
});
