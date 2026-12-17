import { useCallback, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { pathBelow } from "@/lib/entry-below";

/**
 * Leave a full-screen activity (a lesson, a flashcard session) for `to` without keeping it in the
 * history: Back from there never falls into the activity just closed. When `to` is the page it was
 * opened from, this goes back to it instead of adding it a second time.
 */
export function useLeave() {
  const navigate = useNavigate();
  const { state } = useLocation();
  /** Going back takes a moment: a second tap on the close button must not go back twice. */
  const left = useRef(false);

  return useCallback(
    (to: string) => {
      if (left.current) return;
      left.current = true;
      if (pathBelow(state) === to) navigate(-1);
      else navigate(to, { replace: true });
    },
    [navigate, state]
  );
}
