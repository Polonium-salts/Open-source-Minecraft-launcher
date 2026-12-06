import * as React from "react";
import { cn } from "cn";
import { SlotClone } from "./slot";

type BadgeVariant =
  | "default"
  | "secondary"
  | "destructive"
  | "outline"
  | "ghost"
  | "link";

const BADGE_BASE =
  "badge badge-sm w-fit shrink-0 gap-1 whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3";

const BADGE_VARIANT_MAP: Record<BadgeVariant, string> = {
  default: "badge-primary",
  secondary: "badge-secondary",
  destructive: "badge-error",
  outline: "badge-outline",
  ghost: "badge-ghost",
  link: "badge-ghost text-primary underline-offset-4 hover:underline",
};

function badgeVariants({
  variant = "default",
  className,
}: {
  variant?: BadgeVariant;
  className?: string;
} = {}) {
  return cn(BADGE_BASE, BADGE_VARIANT_MAP[variant], className);
}

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> & {
  variant?: BadgeVariant;
  asChild?: boolean;
}) {
  const classes = badgeVariants({ variant, className });

  if (asChild) {
    return (
      <SlotClone
        data-slot="badge"
        data-variant={variant}
        className={classes}
        {...(props as React.HTMLAttributes<HTMLElement>)}
      />
    );
  }

  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={classes}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
