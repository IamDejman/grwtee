import { useEffect, useRef, useState, useSyncExternalStore, type DependencyList } from "react";

/** Data already shown once. Going Back hands a screen the same data again, by then out of date. */
const shown = new WeakSet<object>();

/** The last save sent on leaving a screen, and when it ended: a page asked for around then may have missed it. */
let parting: Promise<unknown> = Promise.resolve();
let partedAt = -Infinity;
const RECENT = 30_000;

export function leaveWith(save: Promise<unknown>) {
  parting = save.catch(() => undefined);
  partedAt = Infinity;
  void parting.then(() => {
    partedAt = performance.now();
  });
}

const isFresh = (first: object) => !shown.has(first) && performance.now() - partedAt > RECENT;

/**
 * Loads what a screen shows, unless `first`, read along with the page, is still up to date.
 * Answers `first` when it was up to date on opening. A list can show an older one while it loads,
 * but an editor must not: it would save over what changed since.
 */
export function useFirst<T extends object>(first: T | null, load: () => unknown, deps: DependencyList = []): T | null {
  const [ready] = useState(() => (first && isFresh(first) ? first : null));
  const opened = useRef(false);
  useEffect(() => {
    const upToDate = !opened.current && ready !== null && isFresh(ready);
    opened.current = true;
    if (first) shown.add(first);
    if (!upToDate) void parting.then(load);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `load` is new on every render; the screen says when to load again
  }, deps);
  return ready;
}

const noSubscribe = () => () => undefined;

/** False in the page the server sends, so an editor isn't there to type in before it can save. */
export const useHydrated = () => useSyncExternalStore(noSubscribe, () => true, () => false);
