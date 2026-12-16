import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

/** What had focus when each open dialog appeared. Lets a closing dialog find a live opener
 *  even when its own opener sat in another dialog that has closed too. */
const openers = new WeakMap<Element, HTMLElement | null>();

/** Dialogs can overlap (a confirmation over a form, an error over both), so the page is
 *  unlocked only when the last one closes, in whatever order they go. */
let scrollLocks = 0;
let unlockedOverflow = "";

function lockScroll() {
  if (scrollLocks++ === 0) {
    unlockedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  return () => {
    if (--scrollLocks === 0) document.body.style.overflow = unlockedOverflow;
  };
}

/** The element to go back to. A menu closes as its item runs, so its trigger stands in for the item. */
function currentOpener(): HTMLElement | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || active === document.body) return null;
  const menu = active.closest('[role="menu"]');
  return menu?.parentElement?.querySelector<HTMLElement>("[aria-haspopup]") ?? active;
}

function returnFocus(opener: HTMLElement | null) {
  let target = opener;
  while (target && !target.isConnected) {
    const dialog: Element | null = target.closest('[aria-modal="true"]');
    target = (dialog && openers.get(dialog)) ?? null;
  }
  target?.focus({ preventScroll: true });
  if (document.activeElement === target) return;

  // The opener is gone or cannot take focus. A dialog still open beneath comes first: its button
  // may have been disabled while saving, which leaves nothing focused when an error opens over it.
  const beneath = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].pop();
  if (beneath) return beneath.focus({ preventScroll: true });

  // Otherwise the start of the page content, not the top of the document.
  const main = document.getElementById("main-content");
  if (!main) return;
  if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
  main.style.outline = "none";
  main.focus({ preventScroll: true });
}

/**
 * Keyboard and focus behaviour of a modal dialog: focus moves in and cannot leave, Escape
 * closes only the top dialog, and focus goes back to what opened it.
 * `contentRef` is the element with `aria-modal="true"` and `tabIndex={-1}`.
 */
export function useDialogFocus(
  isOpen: boolean,
  contentRef: RefObject<HTMLElement>,
  onClose: () => void
) {
  // Read during the render that opens the dialog: an autoFocus field takes focus before effects run.
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (isOpen && !wasOpen.current) opener.current = currentOpener();
  wasOpen.current = isOpen;

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const content = contentRef.current;
    if (!isOpen || !content) return;

    openers.set(content, opener.current);
    const unlockScroll = lockScroll();
    if (!content.contains(document.activeElement)) content.focus();

    function handleKeyDown(e: KeyboardEvent) {
      const dialogs = document.querySelectorAll('[aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== content) return;

      // defaultPrevented: a menu inside the dialog already used this Escape.
      if (e.key === "Escape" && !e.defaultPrevented && !e.isComposing) onCloseRef.current();
      if (e.key === "Tab") trapTab(e, content!);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      unlockScroll();
      if (content.isConnected) return; // StrictMode re-runs effects without closing anything
      const active = document.activeElement;
      if (!active || active === document.body || content.contains(active)) returnFocus(opener.current);
    };
  }, [isOpen, contentRef]);
}

function trapTab(e: KeyboardEvent, content: HTMLElement) {
  const focusable = content.querySelectorAll<HTMLElement>(FOCUSABLE);
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (!first || !last) {
    e.preventDefault();
    content.focus();
  } else if (e.shiftKey && (active === first || active === content || !content.contains(active))) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (active === last || !content.contains(active))) {
    e.preventDefault();
    first.focus();
  }
}
