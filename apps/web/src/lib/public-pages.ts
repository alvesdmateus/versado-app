import landing from "../i18n/locales/en/landing.json";

/**
 * The public pages other sites link to. Link previews and some crawlers never run JavaScript, so the build
 * writes each page's tags into its own HTML file (`vite-public-pages.ts`). Keep this file free of browser code.
 */
export const SITE_URL = "https://versado.live";
export const SAMPLE_LESSON_PATH = "/try/square-of-a-sum";

export interface PublicPage {
  path: string;
  title: string;
  description: string;
  /** 1200 x 630 preview in `public/`, drawn by `brand/previews`. */
  image: string;
  imageAlt: string;
}

export const HOME_PAGE: PublicPage = { path: "/", image: "/images/previews/home.png", ...landing.meta.home };

export const SHARED_PAGES: PublicPage[] = [
  { path: SAMPLE_LESSON_PATH, image: "/images/previews/square-of-a-sum.png", ...landing.meta.sample },
];

/** Everything the sitemap lists: pages that read the same for everyone, signed in or not. */
export const SITEMAP_PATHS = ["/", ...SHARED_PAGES.map((page) => page.path), "/privacy", "/terms", "/delete-account"];
