import * as React from "react";
import { cn } from "cn";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("skeleton overflow-hidden rounded-lg bg-muted", className)}
      {...props}
    >
      {React.createElement("md-skeleton", { height: "100%", className: "block h-full" })}
    </div>
  );
}

export { Skeleton };
