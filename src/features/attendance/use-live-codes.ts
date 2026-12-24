"use client";

import { useCallback, useEffect, useState } from "react";

import type { LiveAnswer } from "./types";

const POLL_MS = 2000;

type Shown = { code: string; elapsed: number; duration: number };
type Live<Item> = { answer: LiveAnswer<Item>; receivedAt: number };

/**
 * Asks the server for the code and the list every two seconds while check-in is open. The server's
 * clock decides; this device only counts the milliseconds since the answer.
 */
export function useLiveCodes<Item>(url: string, isActive: boolean, onClosed: () => void) {
  const [live, setLive] = useState<Live<Item>>();
  const [code, setCode] = useState<Shown>();

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) return;
      const answer = (await response.json()) as LiveAnswer<Item>;
      setLive({ answer, receivedAt: performance.now() });
    } catch {
      // Offline. The code disappears by itself when its time is over, and the next try may work.
    }
  }, [url]);

  useEffect(() => {
    if (!isActive) return;
    let timer: ReturnType<typeof setTimeout>;
    let isStopped = false;
    const next = async () => {
      if (document.visibilityState === "visible") await refresh();
      if (!isStopped) timer = setTimeout(next, POLL_MS);
    };
    timer = setTimeout(next, 0);
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }, [isActive, refresh]);

  useEffect(() => {
    if (!live || !isActive) return;
    let timer: ReturnType<typeof setTimeout>;
    const show = () => {
      const since = performance.now() - live.receivedAt;
      const current = live.answer.codes.find(({ endsIn }) => endsIn > since);
      if (!current) return setCode(undefined);
      setCode((old) =>
        old?.code === current.code
          ? old
          : { code: current.code, elapsed: since - current.startsIn, duration: current.endsIn - current.startsIn },
      );
      timer = setTimeout(show, Math.max(0, current.endsIn - since) + 5);
    };
    timer = setTimeout(show, 0);
    return () => clearTimeout(timer);
  }, [live, isActive]);

  // Closed on another device, or the session ended.
  const isOver = isActive && live?.answer.isOpen === false;
  useEffect(() => {
    if (isOver) onClosed();
  }, [isOver, onClosed]);

  return { marks: isActive ? live?.answer.marks : undefined, code: isOver ? undefined : code, isOver, refresh };
}
