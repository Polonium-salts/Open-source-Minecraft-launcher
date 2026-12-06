import * as React from "react";
import { cn } from "cn";

export function mergeRefs<T>(
  ...refs: Array<React.Ref<T> | undefined | null>
): React.RefCallback<T> {
  return (value) => {
    for (const ref of refs) {
      if (!ref) continue;
      if (typeof ref === "function") {
        ref(value);
      } else {
        (ref as React.MutableRefObject<T | null>).current = value;
      }
    }
  };
}

type AnyProps = Record<string, unknown>;

function composeEventHandlers(
  childHandler: unknown,
  slotHandler: unknown,
): ((...args: unknown[]) => void) | undefined {
  if (typeof childHandler !== "function" && typeof slotHandler !== "function") {
    return undefined;
  }
  return (...args: unknown[]) => {
    if (typeof childHandler === "function") {
      childHandler(...args);
    }
    if (typeof slotHandler === "function") {
      slotHandler(...args);
    }
  };
}

function mergeSlotProps(slotProps: AnyProps, childProps: AnyProps): AnyProps {
  const merged: AnyProps = { ...slotProps };
  for (const propName of Object.keys(childProps)) {
    const slotVal = slotProps[propName];
    const childVal = childProps[propName];
    if (propName === "ref") {
      merged.ref = mergeRefs(
        slotVal as React.Ref<unknown> | undefined,
        childVal as React.Ref<unknown> | undefined,
      );
    } else if (/^on[A-Z]/.test(propName)) {
      const composed = composeEventHandlers(childVal, slotVal);
      if (composed) merged[propName] = composed;
    } else if (propName === "style") {
      merged.style = {
        ...(slotVal as React.CSSProperties | undefined),
        ...(childVal as React.CSSProperties | undefined),
      };
    } else if (propName === "className") {
      merged.className = cn(slotVal as string | undefined, childVal as string | undefined);
    } else if (childVal !== undefined) {
      merged[propName] = childVal;
    }
  }
  return merged;
}

/** Lightweight replacement for Radix Slot when `asChild` is passed. */
export function SlotClone({
  children,
  ref,
  ...props
}: React.HTMLAttributes<HTMLElement> & {
  children?: React.ReactNode;
  ref?: React.Ref<HTMLElement>;
}) {
  if (!React.isValidElement(children)) {
    return null;
  }
  const childProps = (children.props ?? {}) as AnyProps;
  const merged = mergeSlotProps({ ...props, ref }, childProps);
  return React.cloneElement(children as React.ReactElement<AnyProps>, merged);
}
