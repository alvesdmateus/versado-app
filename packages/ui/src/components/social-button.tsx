import type { ReactNode } from "react";
import { Button, type ButtonProps } from "./button";

export interface SocialButtonProps extends Omit<ButtonProps, "variant" | "size" | "fullWidth"> {
  icon: ReactNode;
  children: ReactNode;
}

export function SocialButton({ icon, children, ...props }: SocialButtonProps) {
  return (
    <Button type="button" variant="secondary" size="lg" fullWidth {...props}>
      {icon}
      {children}
    </Button>
  );
}
