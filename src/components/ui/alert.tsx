import * as React from "react";
import { cn } from "cn";

type AlertVariant = "default" | "destructive";

const ALERT_BASE =
  "alert w-full text-left text-sm [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-current";

const ALERT_VARIANT_MAP: Record<AlertVariant, string> = {
  default: "bg-base-200 border border-base-300 text-base-content",
  destructive:
    "alert-error alert-soft *:data-[slot=alert-description]:text-error/90",
};

function alertVariants({
  variant = "default",
  className,
}: {
  variant?: AlertVariant;
  className?: string;
} = {}) {
  return cn(ALERT_BASE, ALERT_VARIANT_MAP[variant], className);
}

function Alert({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: AlertVariant }) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={alertVariants({ variant, className })}
      {...props}
    />
  );
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("font-semibold tracking-tight", className)}
      {...props}
    />
  );
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-sm opacity-85 [&_p]:leading-relaxed", className)}
      {...props}
    />
  );
}

export { Alert, AlertTitle, AlertDescription, alertVariants };
