const RETRY_AFTER_MS = 1000;

/**
 * Compares this page with the one the site serves now. A deploy renames the files, so a page left open since
 * before it asks for names that are gone. With the service worker in charge both always match.
 */
async function publishedBuild(): Promise<"same" | "newer" | "unreachable"> {
  const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute("src");
  try {
    const answer = await fetch("/", { cache: "no-store" });
    const html = answer.ok ? await answer.text() : "";
    // A network's sign-in page can answer in the site's place.
    if (!html.includes('id="root"')) return "unreachable";
    return !running || html.includes(running) ? "same" : "newer";
  } catch {
    return "unreachable";
  }
}

/**
 * Runs an `import()` so that a dropped connection or a new deploy does not end in a crash: it tries twice,
 * then reloads if the site has a newer build. `byHand` is for a learner who pressed "Try again": if the site
 * answers, it reloads anyway, because some browsers never ask again for a file that failed once.
 */
export async function loadChunk<T>(load: () => Promise<T>, byHand = false): Promise<T> {
  try {
    return await load();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
  }
  try {
    return await load();
  } catch (error) {
    const build = await publishedBuild();
    if (build === "newer" || (byHand && build === "same")) {
      window.location.reload();
      return new Promise<never>(() => {}); // The page is going away.
    }
    throw error;
  }
}
