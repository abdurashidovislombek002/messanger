import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";

export default defineConfig({
  site: process.env.SITE_URL || "http://localhost:4321",
  integrations: [tailwind({ applyBaseStyles: false })],
  prefetch: true,
  compressHTML: true,
  build: {
    inlineStylesheets: "auto"
  }
});
