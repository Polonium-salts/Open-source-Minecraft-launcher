import * as React from "react";
import { cn } from "cn";

type SliderProps = Omit<
  React.ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type"
> & {
  value?: number[];
  defaultValue?: number[];
  min?: number;
  max?: number;
  step?: number;
  onValueChange?: (value: number[]) => void;
  onValueCommit?: (value: number[]) => void;
};

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  step = 1,
  disabled,
  onValueChange,
  onValueCommit,
  onPointerUp,
  onKeyUp,
  ...props
}: SliderProps) {
  const isControlled = Array.isArray(value);
  const [internalValue, setInternalValue] = React.useState<number>(
    Array.isArray(defaultValue) && defaultValue.length > 0 ? defaultValue[0] : min,
  );

  const currentValue = isControlled ? (value[0] ?? min) : internalValue;

  const commit = (val: number) => {
    onValueCommit?.([val]);
  };

  return (
    <div
      data-slot="slider"
      data-disabled={disabled ? "" : undefined}
      className={cn(
        "relative flex w-full items-center select-none data-[disabled]:opacity-75",
        className,
      )}
    >
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={currentValue}
        onChange={(event) => {
          const next = Number(event.currentTarget.value);
          if (!isControlled) {
            setInternalValue(next);
          }
          onValueChange?.([next]);
        }}
        onPointerUp={(event) => {
          onPointerUp?.(event);
          commit(Number(event.currentTarget.value));
        }}
        onKeyUp={(event) => {
          onKeyUp?.(event);
          commit(Number(event.currentTarget.value));
        }}
        className="range range-primary range-xs w-full"
        {...props}
      />
    </div>
  );
}

export { Slider };
