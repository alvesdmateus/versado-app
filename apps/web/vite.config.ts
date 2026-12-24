import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { sentryVitePlugin } from "@sentry/bundler-plugins/vite";
import { fileURLToPath, URL } from "url";
import { readFileSync } from "fs";
import { publicPages } from "./vite-public-pages";
import { SUPPORTED_BROWSERS } from "./supported-browsers";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
// Same format as the API's release tag, so a crash on either side names one deploy.
const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7);
const release = `versado@${version}${commit ? `+${commit}` : ""}`;

/**
 * Uploads source maps to Sentry so crashes name the original lines. Needs all three build variables;
 * without them no source map is made. The maps are never written to dist, so they are not public.
 */
function sourceMapUpload() {
  const { SENTRY_AUTH_TOKEN: authToken, SENTRY_ORG: org, SENTRY_PROJECT: project } = process.env;
  if (!authToken || !org || !project) return [];
  return sentryVitePlugin({
    authToken,
    org,
    project,
    telemetry: false,
    release: { name: release, inject: false, setCommits: false },
    sourcemaps: { delete: true },
    // A Sentry outage must not block a deploy.
    errorHandler: (error) => console.warn(`Source maps were not uploaded: ${error.message}`),
  });
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __RELEASE__: JSON.stringify(release),
  },
  build: { target: SUPPORTED_BROWSERS },
  plugins: [
    tailwindcss(),
    react(),
    publicPages(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false, // Registered by lib/app-update.ts.
      includeAssets: ["favicon.svg", "apple-touch-icon-180x180.png"],
      manifest: {
        name: "Versado",
        short_name: "Versado",
        description: "Learn by moving things, predicting, and only then reading the formula.",
        theme_color: "#eef1f4",
        background_color: "#ffffff",
        display: "standalone",
        orientation: "portrait",
        scope: "/",
        start_url: "/",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      injectManifest: {
        target: SUPPORTED_BROWSERS,
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,mp3}"],
        // Not needed offline: crash reports (downloaded only by learners who agree), and the moving sign-in
        // background, which is three.js for decoration.
        globIgnores: ["**/node_modules/**/*", "assets/sentry-*.js", "assets/LatticeBackdrop-*.js", "images/previews/**", "try/**"],
        // The service worker is a separate build, which would publish the map made for Sentry.
        sourcemap: false,
      },
    }),
    sourceMapUpload(),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
