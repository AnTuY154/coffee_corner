import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// base "./" so the built game also works from a subpath
// (e.g. GitHub Pages project sites) without extra configuration.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss()],
});
