const ASKED = "versado:fluent-leave-asked";

/** True once the learner has been asked to stay. Lasts until the tab closes, through the trip to Stripe. */
export function wasAskedToStay(): boolean {
  try {
    return window.sessionStorage.getItem(ASKED) !== null;
  } catch {
    return true; // Nowhere to remember the answer: better never to ask than to ask every time.
  }
}

export function rememberAskedToStay() {
  try {
    window.sessionStorage.setItem(ASKED, "1");
  } catch {
    // Storage is blocked, and then the question never opens.
  }
}
