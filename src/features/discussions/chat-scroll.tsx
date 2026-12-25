"use client";

import { useEffect, useRef } from "react";

const NEAR_THE_END = 120;

type Props = { label: string; lastId: string | undefined; isLastMine: boolean; children: React.ReactNode };

/** Opens at the newest message, and follows new ones unless someone is reading older ones. */
export function ChatScroll({ label, lastId, isLastMine, children }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef<string>(undefined);
  /** Kept while scrolling, because a new message changes the height before the check. */
  const isAtEnd = useRef(true);

  useEffect(() => {
    const element = box.current;
    if (!element || shown.current === lastId) return;
    if (shown.current === undefined || isLastMine || isAtEnd.current) element.scrollTop = element.scrollHeight;
    shown.current = lastId;
  }, [isLastMine, lastId]);

  return (
    <div
      ref={box}
      role="log"
      aria-label={label}
      tabIndex={0}
      onScroll={({ currentTarget: { scrollHeight, scrollTop, clientHeight } }) => {
        isAtEnd.current = scrollHeight - scrollTop - clientHeight < NEAR_THE_END;
      }}
      className="max-h-[60dvh] min-h-40 overflow-y-auto overscroll-contain rounded-md border bg-surface p-4"
    >
      {children}
    </div>
  );
}
