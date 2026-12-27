import type { Page } from "@playwright/test";

/** What is wrong with the screen as it stands, in words; empty when nothing is. */
export const faults = (page: Page, colours = true) =>
  page.evaluate((colours) => {
    const out: string[] = [];
    const name = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;
    const seen = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest(".sr-only");
    };
    const wide = document.documentElement.scrollWidth - innerWidth;
    if (wide > 0) out.push(`the page is ${wide} px too wide`);

    for (const el of document.querySelectorAll<HTMLElement>("button, a[href], input, [role=switch], [role=radio]")) {
      if (!seen(el) || getComputedStyle(el).display === "inline") continue; // a link inside a sentence is as tall as its line
      const r = (el.closest("label") ?? el).getBoundingClientRect();
      // A target may reach past what is drawn (::before, or the row around it): press 21 px from its middle to find out.
      el.scrollIntoView({ block: "center", inline: "nearest" });
      const now = el.getBoundingClientRect();
      const [x, y] = [now.left + now.width / 2, now.top + now.height / 2];
      const hit = (dx: number, dy: number) => {
        const under = document.elementFromPoint(x + dx, y + dy);
        return !!under && (el.contains(under) || (!!el.closest("label") && el.closest("label")!.contains(under)));
      };
      const tall = r.height >= 43.5 || (hit(0, -21) && hit(0, 21));
      const broad = r.width >= 43.5 || (hit(-21, 0) && hit(21, 0));
      if (!tall || !broad) out.push(`${name(el)} is a ${Math.round(r.width)} x ${Math.round(r.height)} target`);
    }
    scrollTo(0, 0);

    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (css: string): number[] => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = css;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!)).concat(1);
    const behind = (el: Element | null): number[] => {
      if (!el) return rgba(getComputedStyle(document.body).backgroundColor);
      const own = rgba(getComputedStyle(el).backgroundColor);
      return own[3]! >= 0.99 ? own : over(own, behind(el.parentElement));
    };
    const light = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const checked = new Set<Element>();
    for (let node = words.nextNode(); node; node = words.nextNode()) {
      const el = node.parentElement!;
      if (!node.textContent!.trim() || checked.has(el) || !seen(el) || el.closest("svg, script, style")) continue;
      checked.add(el);
      const style = getComputedStyle(el);
      // A word that no longer fits its own box, unless it is meant to end in an ellipsis.
      const cut = style.overflowX !== "visible" && style.textOverflow !== "ellipsis" && style.webkitLineClamp === "none";
      if (cut && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)) out.push(`${name(el)} is cut`);
      if (!colours || el.closest(":disabled, [aria-disabled=true]")) continue;
      const back = behind(el);
      const [a, b] = [light(over(rgba(style.color), back)), light(back)];
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const size = parseFloat(style.fontSize);
      const needed = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
      if (ratio < needed - 0.01) out.push(`${name(el)} has contrast ${ratio.toFixed(2)}`);
    }
    return [...new Set(out)];
  }, colours);
