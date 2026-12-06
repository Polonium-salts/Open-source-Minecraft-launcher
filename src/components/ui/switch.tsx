import * as React from "react";
import { cn } from "cn";

function Switch({
  className,
  size = "default",
  checked,
  defaultChecked,
  onCheckedChange,
  onChange,
  disabled,
  ...props
}: Omit<React.ComponentProps<"input">, "size" | "type"> & {
  size?: "sm" | "default";
  onCheckedChange?: (checked: boolean) => void;
}) {
  const [internalChecked, setInternalChecked] = React.useState(Boolean(defaultChecked));
  const isControlled = checked !== undefined;
  const isChecked = isControlled ? Boolean(checked) : internalChecked;

  return (
    <input
      type="checkbox"
      role="switch"
      aria-checked={isChecked}
      data-slot="switch"
      data-size={size}
      data-state={isChecked ? "checked" : "unchecked"}
      data-disabled={disabled ? "" : undefined}
      checked={isControlled ? isChecked : undefined}
      defaultChecked={isControlled ? undefined : defaultChecked}
      disabled={disabled}
      onChange={(event) => {
        const next = event.currentTarget.checked;
        if (!isControlled) {
          setInternalChecked(next);
        }
        onCheckedChange?.(next);
        onChange?.(event);
      }}
      className={cn(
        "toggle toggle-primary shrink-0",
        size === "sm" ? "toggle-xs" : "toggle-sm",
        className,
      )}
      {...props}
    />
  );
}

export { Switch };
