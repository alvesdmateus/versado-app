import { Component, type ReactNode } from "react";
import { reportError } from "@/lib/telemetry";
import { ErrorScreen } from "./ErrorScreen";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

/** For crashes outside the router. The router shows the same screen for a page. */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown): void {
    reportError(error);
  }

  render() {
    return this.state.hasError ? <ErrorScreen /> : this.props.children;
  }
}
