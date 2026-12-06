import * as React from "react";
import { cn } from "cn";

interface RadioGroupContextValue {
  name: string;
  value?: string;
  disabled?: boolean;
  onSelect: (nextValue: string) => void;
}

const RadioGroupContext = React.createContext<RadioGroupContextValue | null>(null);

function RadioGroup({
  className,
  value,
  defaultValue,
  onValueChange,
  name,
  disabled,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "onChange"> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  disabled?: boolean;
}) {
  const autoName = React.useId();
  const [internalValue, setInternalValue] = React.useState(defaultValue);
  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : internalValue;

  const ctxValue = React.useMemo<RadioGroupContextValue>(
    () => ({
      name: name ?? autoName,
      value: currentValue,
      disabled,
      onSelect: (nextValue: string) => {
        if (!isControlled) {
          setInternalValue(nextValue);
        }
        onValueChange?.(nextValue);
      },
    }),
    [autoName, currentValue, disabled, isControlled, name, onValueChange],
  );

  return (
    <RadioGroupContext.Provider value={ctxValue}>
      <div
        role="radiogroup"
        data-slot="radio-group"
        className={cn("grid gap-3", className)}
        {...props}
      >
        {children}
      </div>
    </RadioGroupContext.Provider>
  );
}

function RadioGroupItem({
  className,
  value,
  disabled,
  ...props
}: Omit<React.ComponentProps<"input">, "type" | "checked" | "onChange"> & {
  value: string;
}) {
  const ctx = React.useContext(RadioGroupContext);
  const isChecked = ctx?.value === value;
  const isDisabled = Boolean(disabled || ctx?.disabled);

  return (
    <input
      type="radio"
      name={ctx?.name}
      value={value}
      checked={isChecked}
      disabled={isDisabled}
      data-slot="radio-group-item"
      data-state={isChecked ? "checked" : "unchecked"}
      data-disabled={isDisabled ? "" : undefined}
      onChange={() => {
        if (!isDisabled) {
          ctx?.onSelect(value);
        }
      }}
      className={cn(
        "radio radio-primary radio-sm shrink-0",
        className,
      )}
      {...props}
    />
  );
}

export { RadioGroup, RadioGroupItem };
