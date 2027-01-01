import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://heystack.studio",
  output: "static",
  outDir: "./dist",
  integrations: [sitemap()],
  build: {
    inlineStylesheets: "auto",
  },
});
