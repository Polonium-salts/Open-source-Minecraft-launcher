import type { CSSProperties } from "react";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ theme, ...props }: ToasterProps) => {
  const resolvedTheme =
    theme ??
    (typeof document !== "undefined" &&
    document.documentElement.classList.contains("light")
      ? "light"
      : "dark");
  return (
    <Sonner
      theme={resolvedTheme}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "alert border border-base-300 bg-base-200 text-base-content shadow-lg rounded-box text-sm",
          title: "font-medium",
          description: "text-xs opacity-80",
          success: "alert-success alert-soft",
          error: "alert-error alert-soft",
          warning: "alert-warning alert-soft",
          info: "alert-info alert-soft",
        },
      }}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--color-base-200)",
          "--normal-text": "var(--color-base-content)",
          "--normal-border": "var(--border-color)",
          "--border-radius": "var(--radius-box, 0.5rem)",
        } as CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
