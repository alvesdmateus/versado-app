/**
 * The oldest browsers the app works in, and what the build compiles for. Tailwind v4 has the same floor. It is set by
 * `color-mix()` (Chrome 111), which the boards use with no fallback, and by `@property` (Safari 16.4, Firefox 128).
 *
 * index.html checks for those two features and shows an update message without them. When this list changes, change
 * that check and the README too.
 */
export const SUPPORTED_BROWSERS = ["chrome111", "edge111", "safari16.4", "firefox128"];
