import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { loadLearningContent } from "../../apps/api/src/content";

/**
 * The production build behind a small server, with a stubbed API on the same origin. The dev server has no
 * service worker, so anything about updates or opening offline can only be tested here.
 */
export interface ProductionApp {
  url: string;
  /**
   * Puts another version online: a changed page, and the changed service worker that announces it. As in a real
   * release, the app's scripts get new names and the server no longer has the old ones.
   */
  deploy(version: string): void;
  /** What the API says about the session cookie; "down" drops every API call. */
  session: "active" | "ended" | "down";
  /** Files the server pretends not to have. */
  missing: RegExp | null;
  close(): void;
}

const course = loadLearningContent().find((c) => c.track.id === "mathematics")!;
export const LESSON = course.modules.find((m) => m.id === "math-binomial-square-01")!;
export const CHAPTER_PATH = `/tracks/${LESSON.trackId}/chapters/${LESSON.chapterId}`;
export const LESSON_PATH = `${CHAPTER_PATH}/lessons/${LESSON.id}`;

const progress = {
  userId: "u", stage: 3, predictionAttempts: 0, predictionCorrect: 0, completedAt: null,
  easeFactor: 2.5, interval: 0, repetitions: 0, nextReviewAt: null, lastReviewedAt: null,
};
const user = { id: "u", email: "u@example.com", displayName: "U", tier: "free", emailVerified: true };

function learn(path: string) {
  const modules = course.modules.map((m) => ({ ...m, progressStatus: "available", progress: null }));
  const id = path.match(/^\/api\/learn\/modules\/([^/]+)/)?.[1];
  if (id) return { module: { ...modules.find((m) => m.id === id), progressStatus: "in_progress", progress }, progress };
  if (path === "/api/learn/reviews/due") return { reviews: [{ module: LESSON, progress }], nextReviewAt: null };
  const counts = (of: unknown[]) => ({ moduleCount: of.length, completedCount: 0, nextModuleId: LESSON.id });
  const track = { ...course.track, ...counts(modules), chapterCount: course.chapters.length };
  const chapters = course.chapters.map((chapter) => {
    const own = modules.filter((m) => m.chapterId === chapter.id);
    return { ...chapter, ...counts(own), modules: own };
  });
  return path === "/api/learn/tracks" ? { tracks: [track] } : { track, modules, chapters };
}

const TYPES: Record<string, string> = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".mp3": "audio/mpeg", ".txt": "text/plain",
};

export async function startProductionApp(): Promise<ProductionApp> {
  const dist = mkdtempSync(join(tmpdir(), "versado-e2e-"));
  let version = "1";

  /** Version 1 has the scripts under the names they were built with; later versions add their number. */
  let scripts: string[] = [];
  const suffix = () => (version === "1" ? ".js" : `-${version}.js`);
  const renamed = (text: string) => scripts.reduce((all, name) => all.replaceAll(name, name.replace(".js", suffix())), text);

  /** The same rules as apps/web/vercel.json: a file that exists, or else the app. */
  function file(path: string): { body: Buffer | string; type: string } | null {
    if (app.missing?.test(path)) return null;
    const script = scripts.find((name) => path === `/assets/${name.replace(".js", suffix())}`);
    if (!script && /^\/assets\/.*\.js$/.test(path)) return null;
    const asked = join(dist, script ? `assets/${script}` : path);
    const exists = statSync(asked, { throwIfNoEntry: false })?.isFile();
    if (!exists && path.startsWith("/assets/")) return null;
    const name = exists ? asked : join(dist, "index.html");
    const body = /\.(html|js)$/.test(name) ? renamed(readFileSync(name, "utf8")) : readFileSync(name);
    if (name.endsWith("index.html")) return { body: body.toString().replace("<html", `<html data-version="${version}"`), type: "text/html" };
    if (path === "/sw.js") {
      const changed = body.toString().replace(/("revision":")([^"]+)(","url":"index\.html")/, `$1$2-${version}$3`);
      return { body: changed, type: "text/javascript" };
    }
    return { body, type: TYPES[extname(name)] ?? "application/octet-stream" };
  }

  function api(req: IncomingMessage, res: ServerResponse, path: string) {
    if (app.session === "down") return void req.socket.destroy();
    const reply = (status: number, body: unknown) =>
      void res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (path === "/auth/forgot-password" || path === "/auth/reset-password") return reply(200, { success: true });
    if (path === "/auth/login" || path === "/auth/register") {
      app.session = "active";
      return reply(200, { accessToken: "stub", user });
    }
    if (app.session === "ended") return reply(401, { error: "No session", code: "INVALID_REFRESH" });
    if (path === "/auth/refresh") return reply(200, { accessToken: "stub" });
    if (path === "/auth/me") return reply(200, user);
    if (path.startsWith("/api/learn/")) return reply(200, learn(path));
    return reply(200, { onboardingCompleted: true, activeLearningTrackId: "mathematics", nativeLanguage: "en" });
  }

  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url!, "http://localhost").pathname);
    if (path.startsWith("/api/") || (path.startsWith("/auth/") && req.headers["sec-fetch-dest"] === "empty")) return api(req, res, path);
    const found = file(path);
    if (!found) return void res.writeHead(404).end();
    res.writeHead(200, { "content-type": found.type, "cache-control": "no-cache" }).end(found.body);
  });
  await new Promise<void>((done) => server.listen(0, "localhost", done));
  const url = `http://localhost:${(server.address() as AddressInfo).port}`;

  const app: ProductionApp = {
    url,
    session: "active",
    missing: null,
    deploy: (next) => void (version = next),
    close() {
      server.closeAllConnections();
      server.close();
      rmSync(dist, { recursive: true, force: true });
    },
  };

  const web = resolve(__dirname, "../../apps/web");
  const vite = join(web, "node_modules/vite/bin/vite.js");
  execFileSync(process.execPath, [vite, "build", "--outDir", dist, "--emptyOutDir", "--logLevel", "error"], {
    cwd: web,
    env: { ...process.env, NODE_ENV: "production", VITE_API_URL: url },
    stdio: ["ignore", "ignore", "inherit"],
  });
  scripts = readdirSync(join(dist, "assets")).filter((name) => name.endsWith(".js"));
  return app;
}
