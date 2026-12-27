import { useEffect, useRef } from "react";

const here = () => Boolean((window.history.state as { inWindow?: boolean } | null)?.inWindow);

/** While a window is open, Back closes it and not the page behind it. */
export function useBack(close: () => void) {
  const latest = useRef(close);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    clearTimeout(leaving.current);
    const stay = () => {
      if (!here()) window.history.pushState({ inWindow: true }, "");
    };
    stay();
    const onPop = () => {
      stay(); // in case they choose to keep editing
      latest.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // Not at once: React mounts everything twice in development.
      leaving.current = setTimeout(() => here() && window.history.back());
    };
  }, []);
}
