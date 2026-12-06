import * as React from "react";
import { cn } from "cn";

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "label flex items-center gap-2 p-0 text-sm leading-none font-medium text-foreground select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-75 peer-disabled:cursor-not-allowed peer-disabled:opacity-75",
        className,
      )}
      {...props}
    />
  );
}

export { Label };
