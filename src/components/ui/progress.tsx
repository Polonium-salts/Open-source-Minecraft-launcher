import * as React from "react";
import { cn } from "cn";

function Progress({
  className,
  value = 0,
  max = 100,
  ...props
}: React.ComponentProps<"div"> & {
  value?: number | null;
  max?: number;
}) {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? value : 0;
  const safeMax = max > 0 ? max : 100;
  const percent = Math.max(0, Math.min(100, (numericValue / safeMax) * 100));

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={typeof value === "number" ? Math.round(numericValue) : undefined}
      data-slot="progress"
      className={cn(
        "relative flex h-1 w-full items-center overflow-hidden rounded-full",
        className,
      )}
      {...props}
    >
      {React.createElement("md-progress", {
        value: Math.round(percent), "aria-hidden": true, className: "block w-full",
        indeterminate: value === null ? "" : undefined,
      })}
    </div>
  );
}

export { Progress };
