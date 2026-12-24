import * as React from "react";
import { createPortal } from "react-dom";
import { CheckIcon, ChevronRightIcon, CircleIcon } from "lucide-react";
import { cn } from "cn";

export interface MenuController {
  close: () => void;
}

export const MenuControllerContext = React.createContext<MenuController | null>(null);

interface SubMenuContextValue {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  scheduleClose: () => void;
  cancelClose: () => void;
}

const SubMenuContext = React.createContext<SubMenuContextValue | null>(null);

export const MENU_SURFACE_CLASSES =
  "flex flex-col gap-0.5 z-50 min-w-[8rem] overflow-x-hidden overflow-y-auto rounded-box border border-base-300 bg-popover p-1.5 text-base-content shadow-lg outline-none";

export function clampFloatingPoint(
  x: number,
  y: number,
  width: number,
  height: number,
  padding = 8,
): { left: number; top: number } {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 720;
  const left = Math.max(padding, Math.min(x, Math.max(padding, vw - width - padding)));
  const top = Math.max(padding, Math.min(y, Math.max(padding, vh - height - padding)));
  return { left, top };
}

export function useDismissFloatingMenu(
  open: boolean,
  onClose: () => void,
  refs: Array<React.RefObject<HTMLElement | null>>,
) {
  React.useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      // Ignore clicks inside any sub-menu portal belonging to this floating layer
      if (target instanceof Element && target.closest("[data-floating-menu]")) {
        return;
      }
      for (const ref of refs) {
        if (ref.current && ref.current.contains(target)) {
          return;
        }
      }
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };

    const handleWindowBlur = () => onClose();

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleWindowBlur);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleWindowBlur);
    };
  }, [open, onClose, refs]);
}

export function MenuGroup({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="group"
      className={cn("flex flex-col gap-0.5", className)}
      {...props}
    />
  );
}

export function MenuLabel({
  className,
  inset,
  ...props
}: React.ComponentProps<"div"> & { inset?: boolean }) {
  return (
    <div
      data-inset={inset}
      className={cn(
        "menu-title px-2 py-1.5 text-sm font-medium text-muted-foreground data-[inset=true]:pl-8",
        className,
      )}
      {...props}
    />
  );
}

export function MenuSeparator({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      role="separator"
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export function MenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function MenuItemBase({
  className,
  inset,
  variant = "default",
  disabled,
  onSelect,
  onClick,
  children,
  ...props
}: Omit<React.ComponentProps<"button">, "onSelect"> & {
  inset?: boolean;
  variant?: "default" | "destructive";
  onSelect?: (event: Event) => void;
}) {
  const controller = React.useContext(MenuControllerContext);

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      data-inset={inset}
      data-variant={variant}
      data-disabled={disabled ? "" : undefined}
      onClick={(event) => {
        if (disabled) return;
        const syntheticSelect = new Event("select", { cancelable: true });
        onSelect?.(syntheticSelect);
        onClick?.(event);
        if (!syntheticSelect.defaultPrevented && !event.defaultPrevented) {
          controller?.close();
        }
      }}
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-75 data-[inset=true]:pl-8 data-[variant=destructive]:text-destructive data-[variant=destructive]:hover:bg-destructive/10 data-[variant=destructive]:hover:text-destructive data-[variant=destructive]:focus-visible:bg-destructive/10 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground data-[variant=destructive]:*:[svg]:text-destructive!",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function MenuCheckboxItemBase({
  className,
  children,
  checked,
  disabled,
  onCheckedChange,
  onSelect,
  onClick,
  ...props
}: Omit<React.ComponentProps<"button">, "onSelect"> & {
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onSelect?: (event: Event) => void;
}) {
  const controller = React.useContext(MenuControllerContext);

  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={Boolean(checked)}
      disabled={disabled}
      data-state={checked ? "checked" : "unchecked"}
      data-disabled={disabled ? "" : undefined}
      onClick={(event) => {
        if (disabled) return;
        const syntheticSelect = new Event("select", { cancelable: true });
        onSelect?.(syntheticSelect);
        onCheckedChange?.(!checked);
        onClick?.(event);
        if (!syntheticSelect.defaultPrevented && !event.defaultPrevented) {
          controller?.close();
        }
      }}
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-left text-sm outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-75 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
        {checked ? <CheckIcon className="size-4 text-primary" /> : null}
      </span>
      {children}
    </button>
  );
}

const MenuRadioGroupContext = React.createContext<{
  value?: string;
  onValueChange?: (value: string) => void;
} | null>(null);

export function MenuRadioGroupBase({
  value,
  onValueChange,
  children,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  const ctx = React.useMemo(() => ({ value, onValueChange }), [value, onValueChange]);
  return (
    <MenuRadioGroupContext.Provider value={ctx}>
      <div role="radiogroup" className={cn("flex flex-col gap-0.5", className)} {...props}>
        {children}
      </div>
    </MenuRadioGroupContext.Provider>
  );
}

export function MenuRadioItemBase({
  className,
  children,
  value,
  disabled,
  onSelect,
  onClick,
  ...props
}: Omit<React.ComponentProps<"button">, "onSelect"> & {
  value: string;
  onSelect?: (event: Event) => void;
}) {
  const controller = React.useContext(MenuControllerContext);
  const radioCtx = React.useContext(MenuRadioGroupContext);
  const checked = radioCtx?.value === value;

  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      disabled={disabled}
      data-state={checked ? "checked" : "unchecked"}
      data-disabled={disabled ? "" : undefined}
      onClick={(event) => {
        if (disabled) return;
        const syntheticSelect = new Event("select", { cancelable: true });
        onSelect?.(syntheticSelect);
        radioCtx?.onValueChange?.(value);
        onClick?.(event);
        if (!syntheticSelect.defaultPrevented && !event.defaultPrevented) {
          controller?.close();
        }
      }}
      className={cn(
        "relative flex w-full cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-left text-sm outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-75 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
        {checked ? <CircleIcon className="size-2 fill-current text-primary" /> : null}
      </span>
      {children}
    </button>
  );
}

export function MenuSubBase({ children }: { children?: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);

  const cancelClose = React.useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = React.useCallback(() => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 120);
  }, [cancelClose]);

  React.useEffect(() => () => cancelClose(), [cancelClose]);

  const value = React.useMemo<SubMenuContextValue>(
    () => ({ open, setOpen, triggerRef, scheduleClose, cancelClose }),
    [open, scheduleClose, cancelClose],
  );

  return <SubMenuContext.Provider value={value}>{children}</SubMenuContext.Provider>;
}

export function MenuSubTriggerBase({
  className,
  inset,
  children,
  disabled,
  ...props
}: React.ComponentProps<"button"> & { inset?: boolean }) {
  const ctx = React.useContext(SubMenuContext);

  return (
    <button
      ref={ctx?.triggerRef}
      type="button"
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={Boolean(ctx?.open)}
      disabled={disabled}
      data-inset={inset}
      data-state={ctx?.open ? "open" : "closed"}
      onMouseEnter={() => {
        if (disabled) return;
        ctx?.cancelClose();
        ctx?.setOpen(true);
      }}
      onMouseLeave={() => ctx?.scheduleClose()}
      onClick={(event) => {
        event.stopPropagation();
        if (disabled) return;
        ctx?.cancelClose();
        ctx?.setOpen((prev) => !prev);
      }}
      className={cn(
        "flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground data-[inset=true]:pl-8 data-[state=open]:bg-accent data-[state=open]:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-4" />
    </button>
  );
}

export function MenuSubContentBase({
  className,
  style,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const ctx = React.useContext(SubMenuContext);
  const contentRef = React.useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = React.useState<{ left: number; top: number }>({
    left: -9999,
    top: -9999,
  });

  React.useLayoutEffect(() => {
    if (!ctx?.open) return;
    const triggerEl = ctx.triggerRef.current;
    const contentEl = contentRef.current;
    if (!triggerEl || !contentEl) return;

    const tr = triggerEl.getBoundingClientRect();
    const cr = contentEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const preferRight = tr.right + 4 + cr.width <= vw - 8;
    const rawLeft = preferRight ? tr.right + 4 : tr.left - cr.width - 4;
    const rawTop = tr.top - 4;
    setCoords(clampFloatingPoint(rawLeft, rawTop, cr.width, cr.height));
  }, [ctx?.open, ctx?.triggerRef]);

  if (!ctx?.open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      ref={contentRef}
      role="menu"
      data-floating-menu=""
      data-state="open"
      onMouseEnter={() => ctx.cancelClose()}
      onMouseLeave={() => ctx.scheduleClose()}
      style={{
        position: "fixed",
        left: coords.left,
        top: coords.top,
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
