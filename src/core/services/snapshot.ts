/** Stable functions for React's useSyncExternalStore and non-React plugins. */
export class Snapshot<T> {
  private value: T;
  private readonly listeners = new Set<() => void>();

  constructor(initial: T) { this.value = initial; }

  read = () => this.value;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  publish = (value: T) => {
    if (Object.is(this.value, value)) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  };
}
