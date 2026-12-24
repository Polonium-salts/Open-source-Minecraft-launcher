import * as React from "react";
import { cn } from "cn";

function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: React.ComponentProps<"div"> & {
  orientation?: "horizontal" | "vertical";
  decorative?: boolean;
}) {
  return (
    <div
      role={decorative ? "none" : "separator"}
      aria-orientation={decorative ? undefined : orientation}
      data-slot="separator"
      data-orientation={orientation}
      className={cn(
        "divider m-0 shrink-0 overflow-hidden",
        orientation === "horizontal"
          ? "h-px w-full"
          : "divider-horizontal h-full w-px",
        className,
      )}
      {...props}
    >
      {React.createElement("md-divider", { vertical: orientation === "vertical" ? "" : undefined, "aria-hidden": true })}
    </div>
  );
}

export { Separator };
