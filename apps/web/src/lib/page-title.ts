import { useEffect } from "react";

/** The tab title while a page is open, in the visitor's language. */
export function usePageTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
