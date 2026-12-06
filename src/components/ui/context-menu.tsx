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
  MenuSeparator,
  MenuShortcut,
  MenuSubBase,
  MenuSubContentBase,
  MenuSubTriggerBase,
  clampFloatingPoint,
  useDismissFloatingMenu,
} from "./menu-primitives";

const GLOBAL_CONTEXT_MENU_EVENT = "osml-context-menu-open";

interface ContextMenuPoint {
  x: number;
  y: number;
}

interface ContextMenuContextValue {
  id: string;
  open: boolean;
  point: ContextMenuPoint;
  openAt: (point: ContextMenuPoint) => void;
  close: () => void;
}

const ContextMenuContext = React.createContext<ContextMenuContextValue | null>(null);

function ContextMenu({
  onOpenChange,
  children,
}: {
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}) {
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  const [point, setPoint] = React.useState<ContextMenuPoint>({ x: 0, y: 0 });

  const openAt = React.useCallback(
    (nextPoint: ContextMenuPoint) => {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(GLOBAL_CONTEXT_MENU_EVENT, { detail: id }));
      }
      setPoint(nextPoint);
      setOpen(true);
      onOpenChange?.(true);
    },
    [id, onOpenChange],
  );

  const close = React.useCallback(() => {
    setOpen(false);
    onOpenChange?.(false);
  }, [onOpenChange]);

  React.useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onOtherOpen = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail !== id) {
        setOpen(false);
        onOpenChange?.(false);
      }
    };
    window.addEventListener(GLOBAL_CONTEXT_MENU_EVENT, onOtherOpen);
    return () => window.removeEventListener(GLOBAL_CONTEXT_MENU_EVENT, onOtherOpen);
  }, [id, onOpenChange, open]);

  const ctxValue = React.useMemo<ContextMenuContextValue>(
    () => ({ id, open, point, openAt, close }),
    [close, id, open, openAt, point],
  );

  const controllerValue = React.useMemo(() => ({ close }), [close]);

  return (
    <ContextMenuContext.Provider value={ctxValue}>
      <MenuControllerContext.Provider value={controllerValue}>
        {children}
      </MenuControllerContext.Provider>
    </ContextMenuContext.Provider>
  );
}

function ContextMenuPortal({ children }: { children?: React.ReactNode }) {
  return <>{children}</>;
}

function ContextMenuTrigger({
  asChild = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"span"> & {
  asChild?: boolean;
  disabled?: boolean;
}) {
  const ctx = React.useContext(ContextMenuContext);
  const triggerElRef = React.useRef<HTMLElement | null>(null);

  // Listen directly on the DOM node so both real right-clicks and synthetic
  // `anchor.dispatchEvent(new MouseEvent("contextmenu", ...))` work reliably.
  React.useEffect(() => {
    const el = triggerElRef.current;
    if (!el || disabled) return;

    const handleNativeContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      let x = event.clientX;
      let y = event.clientY;
      if (x === 0 && y === 0) {
        const rect = el.getBoundingClientRect();
        x = rect.left;
        y = rect.top;
      }
      ctx?.openAt({ x, y });
    };

    el.addEventListener("contextmenu", handleNativeContextMenu);
    return () => el.removeEventListener("contextmenu", handleNativeContextMenu);
  }, [ctx, disabled]);

  if (asChild) {
    return (
      <SlotClone
        ref={triggerElRef}
        data-slot="context-menu-trigger"
        data-state={ctx?.open ? "open" : "closed"}
        {...(props as React.HTMLAttributes<HTMLElement>)}
      >
        {children}
      </SlotClone>
    );
  }

  return (
    <span
      ref={mergeRefs(triggerElRef as React.Ref<HTMLSpanElement>)}
      data-slot="context-menu-trigger"
      data-state={ctx?.open ? "open" : "closed"}
      {...props}
    >
      {children}
    </span>
  );
}

function ContextMenuContent({
  className,
  style,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const ctx = React.useContext(ContextMenuContext);
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = React.useState<{ left: number; top: number }>({
    left: -9999,
    top: -9999,
  });

  const closeMenu = React.useCallback(() => ctx?.close(), [ctx]);
  const dismissRefs = React.useMemo(
    () => [contentRef as React.RefObject<HTMLElement | null>],
    [],
  );
  useDismissFloatingMenu(Boolean(ctx?.open), closeMenu, dismissRefs);

  React.useLayoutEffect(() => {
    if (!ctx?.open) return;
    const contentEl = contentRef.current;
    if (!contentEl) return;
    const rect = contentEl.getBoundingClientRect();
    setCoords(clampFloatingPoint(ctx.point.x, ctx.point.y, rect.width, rect.height));
  }, [ctx?.open, ctx?.point]);

  if (!ctx?.open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={contentRef}
      role="menu"
      data-slot="context-menu-content"
      data-floating-menu=""
      data-state="open"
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

function ContextMenuGroup(props: React.ComponentProps<"div">) {
  return <MenuGroup data-slot="context-menu-group" {...props} />;
}

function ContextMenuItem(props: React.ComponentProps<typeof MenuItemBase>) {
  return <MenuItemBase data-slot="context-menu-item" {...props} />;
}

function ContextMenuCheckboxItem(
  props: React.ComponentProps<typeof MenuCheckboxItemBase>,
) {
  return <MenuCheckboxItemBase data-slot="context-menu-checkbox-item" {...props} />;
}

function ContextMenuLabel(props: React.ComponentProps<typeof MenuLabel>) {
  return <MenuLabel data-slot="context-menu-label" {...props} />;
}

function ContextMenuSeparator(props: React.ComponentProps<typeof MenuSeparator>) {
  return <MenuSeparator data-slot="context-menu-separator" {...props} />;
}

function ContextMenuShortcut(props: React.ComponentProps<typeof MenuShortcut>) {
  return <MenuShortcut data-slot="context-menu-shortcut" {...props} />;
}

function ContextMenuSub(props: React.ComponentProps<typeof MenuSubBase>) {
  return <MenuSubBase {...props} />;
}

function ContextMenuSubTrigger(
  props: React.ComponentProps<typeof MenuSubTriggerBase>,
) {
  return <MenuSubTriggerBase data-slot="context-menu-sub-trigger" {...props} />;
}

function ContextMenuSubContent(
  props: React.ComponentProps<typeof MenuSubContentBase>,
) {
  return <MenuSubContentBase data-slot="context-menu-sub-content" {...props} />;
}

export {
  ContextMenu,
  ContextMenuPortal,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuLabel,
  ContextMenuItem,
  ContextMenuCheckboxItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent,
};
