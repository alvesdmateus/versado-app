import type { Plugin, Rollup } from "vite";
import { HOME_PAGE, SHARED_PAGES, SITE_URL, SITEMAP_PATHS, type PublicPage } from "./src/lib/public-pages";

const MARKER = "<!-- page-tags -->";
const ROOT = '<div id="root">';

const escape = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function pageTags(page: PublicPage): string {
  const meta = (attribute: "name" | "property", key: string, content: string) =>
    `<meta ${attribute}="${key}" content="${escape(content)}" />`;
  const image = SITE_URL + page.image;
  const tags = [
    `<title>${escape(page.title)}</title>`,
    meta("name", "description", page.description),
    meta("property", "og:type", "website"),
    meta("property", "og:site_name", "Versado"),
    meta("property", "og:title", page.title),
    meta("property", "og:description", page.description),
    meta("property", "og:image", image),
    meta("property", "og:image:width", "1200"),
    meta("property", "og:image:height", "630"),
    meta("property", "og:image:alt", page.imageAlt),
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:title", page.title),
    meta("name", "twitter:description", page.description),
    meta("name", "twitter:image", image),
    meta("name", "twitter:image:alt", page.imageAlt),
  ];
  // index.html also answers for every app route (vercel.json), so it must not name one address as its own.
  if (page !== HOME_PAGE) {
    const url = SITE_URL + page.path;
    tags.push(`<link rel="canonical" href="${url}" />`, meta("property", "og:url", url));
  }
  return tags.join("\n    ");
}

/** The app shell with one page's tags, and its words for readers that run no JavaScript. */
export function pageHtml(shell: string, page: PublicPage): string {
  for (const part of [MARKER, ROOT]) if (!shell.includes(part)) throw new Error(`index.html has no ${part}`);
  return shell
    .replace(MARKER, () => pageTags(page))
    .replace(ROOT, () => `<noscript><h1>${escape(page.title)}</h1><p>${escape(page.description)}</p></noscript>\n    ${ROOT}`);
}

/**
 * Asks for the page's own scripts with the app, not after it: a visitor on a slow phone saves a round trip.
 * index.html also opens for learners, who get the Learn hub, so there it asks only as the router would.
 */
function preloadTags(bundle: Rollup.OutputBundle, page: PublicPage): string {
  const chunk = Object.values(bundle).find((file) => file.type === "chunk" && file.name === page.file);
  if (chunk?.type !== "chunk") throw new Error(`${page.file} is not a file of its own`);
  const scripts = [chunk.fileName, ...chunk.imports].filter((name) => {
    const file = bundle[name];
    return file?.type === "chunk" && !file.isEntry;
  });
  if (page !== HOME_PAGE) return scripts.map((name) => `<link rel="modulepreload" crossorigin href="/${name}" />`).join("\n    ");
  return `<script>
      if (location.pathname === "/" && !localStorage.getItem("versado:signed-in")) ${JSON.stringify(scripts)}.forEach(function(name) {
        document.head.appendChild(Object.assign(document.createElement("link"), { rel: "modulepreload", crossOrigin: "", href: "/" + name }));
      });
    </script>`;
}

export function sitemap(): string {
  const urls = SITEMAP_PATHS.map((path) => `  <url><loc>${SITE_URL}${path}</loc></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

/**
 * In a build, writes `<path>/index.html` for each shared page, and the sitemap. Vercel serves a file that exists
 * before it applies the catch-all rewrite, so `/try/...` gets its own tags and the same app.
 */
export function publicPages(): Plugin[] {
  return [
    {
      name: "versado-public-pages:serve",
      apply: "serve",
      transformIndexHtml: (html, { originalUrl }) => {
        if (!html.includes(MARKER)) return; // Another page of the dev server, such as brand/previews.
        const asked = originalUrl?.split("?")[0];
        return pageHtml(html, SHARED_PAGES.find((page) => page.path === asked) ?? HOME_PAGE);
      },
    },
    {
      name: "versado-public-pages:build",
      apply: "build",
      enforce: "post",
      generateBundle(_, bundle) {
        const index = bundle["index.html"];
        if (index?.type !== "asset") return; // The service worker is a build of its own.
        const shell = String(index.source);
        const html = (page: PublicPage) => pageHtml(shell, page).replace("</head>", () => `  ${preloadTags(bundle, page)}\n  </head>`);
        index.source = html(HOME_PAGE);
        for (const page of SHARED_PAGES) {
          this.emitFile({ type: "asset", fileName: `${page.path.slice(1)}/index.html`, source: html(page) });
        }
        this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap() });
      },
    },
  ];
}
