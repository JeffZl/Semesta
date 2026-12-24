"use client";

import { useEffect, useState } from "react";

const EVERY = 15_000;

/** The current time, kept up to date. Starts with the server's time, so both render the same. */
export function useNow(initial: string, every = EVERY): Date {
  const [now, setNow] = useState(() => new Date(initial));

  useEffect(() => {
    const update = () => setNow(new Date());
    const start = setTimeout(update, 0);
    const timer = setInterval(update, every);
    // A phone pauses timers in the background, so catch up when the page is shown again.
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(start);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [every]);

  return now;
}
