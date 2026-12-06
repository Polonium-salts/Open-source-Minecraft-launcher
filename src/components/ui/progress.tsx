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
        "progress progress-primary relative block h-2 w-full overflow-hidden",
        className,
      )}
      {...props}
    >
      <div
        data-slot="progress-indicator"
        className="h-full w-full flex-1 bg-primary transition-transform duration-200"
        style={{ transform: `translateX(-${100 - percent}%)` }}
      />
    </div>
  );
}

export { Progress };
