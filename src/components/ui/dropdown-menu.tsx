import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "cn";
import { SlotClone, mergeRefs } from "./slot";
import {
  MENU_SURFACE_CLASSES,
  MenuCheckboxItemBase,
  MenuControllerContext,
  MenuGroup,
  MenuItemBase,
  MenuLabel,
  MenuRadioGroupBase,
  MenuRadioItemBase,
  MenuSeparator,
  MenuShortcut,
  MenuSubBase,
  MenuSubContentBase,
  MenuSubTriggerBase,
  clampFloatingPoint,
  useDismissFloatingMenu,
} from "./menu-primitives";

const GLOBAL_DROPDOWN_EVENT = "osml-dropdown-menu-open";

interface DropdownContextValue {
  id: string;
  open: boolean;
  setOpen: (next: boolean) => void;
  triggerRef: React.MutableRefObject<HTMLElement | null>;
}

const DropdownMenuContext = React.createContext<DropdownContextValue | null>(null);

function DropdownMenu({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}) {
  const id = React.useId();
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen);
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (next && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(GLOBAL_DROPDOWN_EVENT, { detail: id }));
      }
      if (!isControlled) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [id, isControlled, onOpenChange],
  );

  React.useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onOtherOpen = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail !== id) {
        if (!isControlled) setInternalOpen(false);
        onOpenChange?.(false);
      }
    };
    window.addEventListener(GLOBAL_DROPDOWN_EVENT, onOtherOpen);
    return () => window.removeEventListener(GLOBAL_DROPDOWN_EVENT, onOtherOpen);
  }, [id, isControlled, onOpenChange, open]);

  const ctxValue = React.useMemo<DropdownContextValue>(
    () => ({ id, open, setOpen, triggerRef }),
    [id, open, setOpen],
  );

  const controllerValue = React.useMemo(
    () => ({ close: () => setOpen(false) }),
    [setOpen],
  );

  return (
    <DropdownMenuContext.Provider value={ctxValue}>
      <MenuControllerContext.Provider value={controllerValue}>
        {children}
      </MenuControllerContext.Provider>
    </DropdownMenuContext.Provider>
  );
}

function DropdownMenuPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function DropdownMenuTrigger({
  asChild = false,
  disabled,
  onClick,
  children,
  ...props
}: React.ComponentProps<"button"> & { asChild?: boolean }) {
  const ctx = React.useContext(DropdownMenuContext);

  const handleClick = (event: React.MouseEvent<HTMLElement>) => {
    (onClick as ((e: React.MouseEvent<HTMLElement>) => void) | undefined)?.(event);
    if (event.defaultPrevented || disabled) return;
    ctx?.setOpen(!ctx.open);
  };

  if (asChild) {
    return (
      <SlotClone
        ref={ctx?.triggerRef as React.Ref<HTMLElement>}
        data-slot="dropdown-menu-trigger"
        data-state={ctx?.open ? "open" : "closed"}
        aria-haspopup="menu"
        aria-expanded={Boolean(ctx?.open)}
        onClick={handleClick}
        {...(disabled !== undefined ? { disabled } : {})}
        {...(props as React.HTMLAttributes<HTMLElement>)}
      >
        {children}
      </SlotClone>
    );
  }

  return (
    <button
      ref={mergeRefs(ctx?.triggerRef as React.Ref<HTMLButtonElement>)}
      type="button"
      data-slot="dropdown-menu-trigger"
      data-state={ctx?.open ? "open" : "closed"}
      aria-haspopup="menu"
      aria-expanded={Boolean(ctx?.open)}
      disabled={disabled}
      onClick={handleClick}
      {...props}
    >
      {children}
    </button>
  );
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  align = "center",
  side = "bottom",
  style,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  sideOffset?: number;
  align?: "start" | "center" | "end";
  side?: "top" | "right" | "bottom" | "left";
}) {
  const ctx = React.useContext(DropdownMenuContext);
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = React.useState<{ left: number; top: number }>({
    left: -9999,
    top: -9999,
  });

  const closeMenu = React.useCallback(() => ctx?.setOpen(false), [ctx]);
  const dismissRefs = React.useMemo(
    () => [contentRef as React.RefObject<HTMLElement | null>, ctx?.triggerRef ?? { current: null }],
    [ctx?.triggerRef],
  );
  useDismissFloatingMenu(Boolean(ctx?.open), closeMenu, dismissRefs);

  const updatePosition = React.useCallback(() => {
    const triggerEl = ctx?.triggerRef.current;
    const contentEl = contentRef.current;
    if (!triggerEl || !contentEl) return;

    const tr = triggerEl.getBoundingClientRect();
    const cr = contentEl.getBoundingClientRect();
    const vh = window.innerHeight;

    let resolvedSide = side;
    if (side === "bottom" && tr.bottom + sideOffset + cr.height > vh - 8 && tr.top - sideOffset - cr.height >= 8) {
      resolvedSide = "top";
    } else if (side === "top" && tr.top - sideOffset - cr.height < 8 && tr.bottom + sideOffset + cr.height <= vh - 8) {
      resolvedSide = "bottom";
    }

    let rawLeft = tr.left;
    let rawTop = tr.bottom + sideOffset;

    if (resolvedSide === "bottom" || resolvedSide === "top") {
      rawTop = resolvedSide === "bottom" ? tr.bottom + sideOffset : tr.top - cr.height - sideOffset;
      if (align === "start") rawLeft = tr.left;
      else if (align === "end") rawLeft = tr.right - cr.width;
      else rawLeft = tr.left + tr.width / 2 - cr.width / 2;
    } else {
      rawLeft = resolvedSide === "right" ? tr.right + sideOffset : tr.left - cr.width - sideOffset;
      if (align === "start") rawTop = tr.top;
      else if (align === "end") rawTop = tr.bottom - cr.height;
      else rawTop = tr.top + tr.height / 2 - cr.height / 2;
    }

    setCoords(clampFloatingPoint(rawLeft, rawTop, cr.width, cr.height));
  }, [align, ctx?.triggerRef, side, sideOffset]);

  React.useLayoutEffect(() => {
    if (!ctx?.open) return;
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [ctx?.open, updatePosition]);

  if (!ctx?.open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={contentRef}
      role="menu"
      data-slot="dropdown-menu-content"
      data-floating-menu=""
      data-state="open"
      data-side={side}
      style={{
        position: "fixed",
        left: coords.left,
        top: coords.top,
        maxHeight: "calc(100vh - 16px)",
        ...style,
      }}
      className={cn(MENU_SURFACE_CLASSES, "fixed", className)}
      {...props}
    >
      {children}
    </div>,
    document.body,
  );
}

function DropdownMenuGroup(props: React.ComponentProps<"div">) {
  return <MenuGroup data-slot="dropdown-menu-group" {...props} />;
}

function DropdownMenuItem(props: React.ComponentProps<typeof MenuItemBase>) {
  return <MenuItemBase data-slot="dropdown-menu-item" {...props} />;
}

function DropdownMenuCheckboxItem(
  props: React.ComponentProps<typeof MenuCheckboxItemBase>,
) {
  return <MenuCheckboxItemBase data-slot="dropdown-menu-checkbox-item" {...props} />;
}

function DropdownMenuRadioGroup(
  props: React.ComponentProps<typeof MenuRadioGroupBase>,
) {
  return <MenuRadioGroupBase data-slot="dropdown-menu-radio-group" {...props} />;
}

function DropdownMenuRadioItem(
  props: React.ComponentProps<typeof MenuRadioItemBase>,
) {
  return <MenuRadioItemBase data-slot="dropdown-menu-radio-item" {...props} />;
}

function DropdownMenuLabel(props: React.ComponentProps<typeof MenuLabel>) {
  return <MenuLabel data-slot="dropdown-menu-label" {...props} />;
}

function DropdownMenuSeparator(props: React.ComponentProps<typeof MenuSeparator>) {
  return <MenuSeparator data-slot="dropdown-menu-separator" {...props} />;
}

function DropdownMenuShortcut(props: React.ComponentProps<typeof MenuShortcut>) {
  return <MenuShortcut data-slot="dropdown-menu-shortcut" {...props} />;
}

function DropdownMenuSub(props: React.ComponentProps<typeof MenuSubBase>) {
  return <MenuSubBase {...props} />;
}

function DropdownMenuSubTrigger(
  props: React.ComponentProps<typeof MenuSubTriggerBase>,
) {
  return <MenuSubTriggerBase data-slot="dropdown-menu-sub-trigger" {...props} />;
}

function DropdownMenuSubContent(
  props: React.ComponentProps<typeof MenuSubContentBase>,
) {
  return <MenuSubContentBase data-slot="dropdown-menu-sub-content" {...props} />;
}

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
};
