import * as React from "react";
import { cn } from "cn";
import { SlotClone } from "./slot";

type ButtonVariant =
  | "default"
  | "destructive"
  | "outline"
  | "secondary"
  | "ghost"
  | "link";

type ButtonSize =
  | "default"
  | "xs"
  | "sm"
  | "lg"
  | "icon"
  | "icon-xs"
  | "icon-sm"
  | "icon-lg";

const BUTTON_BASE =
  "btn shrink-0 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

const BUTTON_VARIANT_MAP: Record<ButtonVariant, string> = {
  default: "btn-primary",
  destructive: "btn-error",
  outline: "btn-outline",
  secondary: "btn-secondary",
  ghost: "btn-ghost",
  link: "btn-link",
};

const BUTTON_SIZE_MAP: Record<ButtonSize, string> = {
  default: "btn-sm h-9 px-4",
  xs: "btn-xs gap-1 [&_svg:not([class*='size-'])]:size-3",
  sm: "btn-sm gap-1.5",
  lg: "btn-md px-5",
  icon: "btn-square btn-sm size-9",
  "icon-xs": "btn-square btn-xs [&_svg:not([class*='size-'])]:size-3",
  "icon-sm": "btn-square btn-sm",
  "icon-lg": "btn-square btn-md",
};

function buttonVariants({
  variant = "default",
  size = "default",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    BUTTON_BASE,
    BUTTON_VARIANT_MAP[variant],
    BUTTON_SIZE_MAP[size],
    className,
  );
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}) {
  const classes = buttonVariants({ variant, size, className });

  if (asChild) {
    return (
      <SlotClone
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={classes}
        {...(props as React.HTMLAttributes<HTMLElement>)}
      />
    );
  }

  return (
    <button
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={classes}
      {...props}
    />
  );
}

// Direct kit control for actions that do not need native form or ref forwarding.
export function CerlButton({ children, icon, variant = "filled", disabled, onClick }: {
  children: React.ReactNode;
  icon?: React.ReactNode;
  variant?: "filled" | "tonal" | "outlined" | "text";
  disabled?: boolean;
  onClick: () => void;
}) {
  return React.createElement("md-button", {
    variant, disabled: disabled ? "" : undefined, onClick: disabled ? undefined : onClick,
  }, icon && <span slot="icon" className="inline-flex">{icon}</span>, children);
}

export { Button, buttonVariants };
