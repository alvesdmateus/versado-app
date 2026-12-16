import { Logo } from "@versado/ui";

export function LoadingScreen() {
  return (
    <div
      role="status"
      aria-label="Versado"
      className="flex min-h-dvh items-center justify-center bg-gb-ground"
    >
      <Logo size="lg" className="animate-pulse motion-reduce:animate-none" />
    </div>
  );
}
