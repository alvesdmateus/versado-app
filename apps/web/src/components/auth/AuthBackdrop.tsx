import { Component, lazy, Suspense, type CSSProperties, type ReactNode } from "react";
import still from "@/assets/lattice-still.webp";

// three.js stays out of the main bundle; the form never waits for the backdrop.
const LatticeBackdrop = lazy(() => import("@/components/auth/LatticeBackdrop"));

/** Decoration may fail (its download most of all) without taking the form with it: the plain ground stays. */
class DecorationBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Chrome reports memory rounded to a power of two, so 2 covers phones sold with 2 or 3 GB. Elsewhere it is unknown. */
const hasLittleMemory = () => ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 2;

/**
 * One frame of LatticeBackdrop, for phones that should not download or run it. The file holds only the shape
 * (the canvas at 412 x 915 under reduced motion), so both themes colour it themselves.
 */
function LatticeStill({ isDark }: { isDark: boolean }) {
  const mask = `url("${still}") center / cover no-repeat`;
  const style: CSSProperties = { mask, WebkitMask: mask, backgroundColor: isDark ? "#ffffff" : "var(--color-band-blue)" };
  return <div aria-hidden="true" className="lattice-still pointer-events-none fixed inset-0" style={style} />;
}

export function AuthBackdrop({ isDark }: { isDark: boolean }) {
  if (hasLittleMemory()) return <LatticeStill isDark={isDark} />;
  return (
    <DecorationBoundary>
      <Suspense fallback={null}>
        <LatticeBackdrop isDark={isDark} />
      </Suspense>
    </DecorationBoundary>
  );
}
