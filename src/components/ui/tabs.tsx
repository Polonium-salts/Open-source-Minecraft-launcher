import * as React from "react";
import { cn } from "cn";

type TabsVariant = "default" | "line";
type TabsOrientation = "horizontal" | "vertical";

interface TabsContextValue {
  value?: string;
  orientation: TabsOrientation;
  onSelect: (value: string) => void;
}

const TabsContext = React.createContext<TabsContextValue | null>(null);
const TabsListVariantContext = React.createContext<TabsVariant>("default");

function Tabs({
  className,
  orientation = "horizontal",
  value,
  defaultValue,
  onValueChange,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  orientation?: TabsOrientation;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}) {
  const [internalValue, setInternalValue] = React.useState(defaultValue);
  const isControlled = value !== undefined;
  const activeValue = isControlled ? value : internalValue;

  const ctxValue = React.useMemo<TabsContextValue>(
    () => ({
      value: activeValue,
      orientation,
      onSelect: (nextValue: string) => {
        if (!isControlled) {
          setInternalValue(nextValue);
        }
        onValueChange?.(nextValue);
      },
    }),
    [activeValue, isControlled, onValueChange, orientation],
  );

  return (
    <TabsContext.Provider value={ctxValue}>
      <div
        data-slot="tabs"
        data-orientation={orientation}
        className={cn(
          "group/tabs flex gap-2 data-[orientation=horizontal]:flex-col",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </TabsContext.Provider>
  );
}

function tabsListVariants({
  variant = "default",
  className,
}: {
  variant?: TabsVariant;
  className?: string;
} = {}) {
  return cn(
    "tabs group/tabs-list w-fit",
    variant === "default" ? "tabs-box bg-base-200" : "tabs-border",
    className,
  );
}

function TabsList({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  variant?: TabsVariant;
}) {
  const ctx = React.useContext(TabsContext);
  return (
    <TabsListVariantContext.Provider value={variant}>
      <div
        role="tablist"
        aria-orientation={ctx?.orientation ?? "horizontal"}
        data-slot="tabs-list"
        data-variant={variant}
        className={tabsListVariants({ variant, className })}
        {...props}
      />
    </TabsListVariantContext.Provider>
  );
}

function TabsTrigger({
  className,
  value,
  disabled,
  onClick,
  onKeyDown,
  ...props
}: React.ComponentProps<"button"> & {
  value: string;
}) {
  const ctx = React.useContext(TabsContext);
  const listVariant = React.useContext(TabsListVariantContext);
  const isActive = ctx?.value === value;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isActive}
      disabled={disabled}
      data-slot="tabs-trigger"
      data-state={isActive ? "active" : "inactive"}
      data-disabled={disabled ? "" : undefined}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && !disabled) {
          ctx?.onSelect(value);
        }
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented) return;
        const tablist = event.currentTarget.closest('[role="tablist"]');
        if (!tablist) return;
        const triggers = Array.from(
          tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'),
        );
        const index = triggers.indexOf(event.currentTarget);
        if (index === -1) return;

        let nextIndex = -1;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          nextIndex = (index + 1) % triggers.length;
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          nextIndex = (index - 1 + triggers.length) % triggers.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = triggers.length - 1;
        }

        if (nextIndex !== -1) {
          event.preventDefault();
          const target = triggers[nextIndex];
          target.focus();
          target.click();
        }
      }}
      className={cn(
        "tab gap-1.5 whitespace-nowrap [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        isActive && "tab-active",
        listVariant === "line" && isActive && "border-b-primary",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({
  className,
  value,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  value: string;
}) {
  const ctx = React.useContext(TabsContext);
  const isActive = ctx?.value === value;
  if (!isActive) return null;

  return (
    <div
      role="tabpanel"
      data-slot="tabs-content"
      data-state="active"
      className={cn("flex-1 outline-none", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
