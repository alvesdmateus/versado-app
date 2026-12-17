import { Component, Suspense, type ReactNode } from "react";
import { reportError } from "@/lib/telemetry";

/**
 * Wraps something the page is complete without, such as a backdrop: nothing shows while it loads, and
 * if it fails it stays away. It never reloads the page, which would clear a half-filled form.
 */
export class Decorative extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    reportError(error);
  }

  render() {
    return this.state.failed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}
