/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** App version from apps/web/package.json, injected by vite.config.ts. */
declare const __APP_VERSION__: string;

/** Release tag for crash reports, e.g. "versado@0.1.34+9f7a96b", injected by vite.config.ts. */
declare const __RELEASE__: string;
