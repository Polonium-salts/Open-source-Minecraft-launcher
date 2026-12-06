import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Context, GetEvents, Parameters } from "@cordisjs/core";
import type { LauncherSettings } from "../lib/types";
import type { SettingsUpdater } from "./services/settings";

const CordisReactContext = createContext<Context | null>(null);

export function CordisProvider({
  ctx,
  children,
}: {
  ctx: Context;
  children: ReactNode;
}) {
  return (
    <CordisReactContext.Provider value={ctx}>
      {children}
    </CordisReactContext.Provider>
  );
}

export function useCordis(): Context {
  const ctx = useContext(CordisReactContext);
  if (!ctx) {
    throw new Error("useCordis() must be called inside <CordisProvider>");
  }
  return ctx;
}

export function useService<K extends string & keyof Context>(name: K): Context[K] {
  const ctx = useCordis();
  return ctx[name];
}

export function useCordisEvent<K extends keyof GetEvents<Context>>(
  event: K,
  listener: (...args: Parameters<GetEvents<Context>[K]>) => void,
): void {
  const ctx = useCordis();
  const listenerRef = useRef(listener);
  listenerRef.current = listener;

  useEffect(() => {
    const off = ctx.on(event, ((...args: Parameters<GetEvents<Context>[K]>) => {
      listenerRef.current(...args);
    }) as GetEvents<Context>[K]);
    return () => {
      off();
    };
  }, [ctx, event]);
}

export function useLauncherSettings(): readonly [
  LauncherSettings,
  (updater: SettingsUpdater) => void,
] {
  const settingsService = useService("settings");
  const snapshot = useSyncExternalStore(
    settingsService.subscribe,
    () => settingsService.current,
    () => settingsService.current,
  );
  return [snapshot, settingsService.update] as const;
}
