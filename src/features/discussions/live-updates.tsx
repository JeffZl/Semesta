"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { markPageSeen } from "./actions";
import type { LiveKind } from "./schemas";

const EVERY_MS = 4000;

type Props = {
  kind: LiveKind;
  /** Of the class, question, group, or person. An inbox needs none. */
  id?: string;
  /** What the page shows now. */
  version: string | null;
  /** The address that notifications about this page open. */
  seenHref?: string;
};

/** Looks for new posts while the page is visible, and loads the page again only when there are some. */
export function LiveUpdates({ kind, id = "all", version, seenHref }: Props) {
  const router = useRouter();
  const asked = useRef<string | null>(null);

  useEffect(() => {
    let isOver = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        try {
          const response = await fetch(`/api/live/${kind}/${id}`, { cache: "no-store" });
          // A question that was deleted, or a session that ended, also needs a new page.
          const next = response.ok ? ((await response.json()) as { version: string }).version : `${response.status}`;
          const isNew = next !== version && next !== asked.current;
          if (!isOver && response.status < 500 && isNew) {
            asked.current = next;
            router.refresh();
          }
        } catch {
          // No connection. The next look tries again.
        }
      }
      if (!isOver) timer = setTimeout(look, EVERY_MS);
    };
    timer = setTimeout(look, EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void look();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      isOver = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [id, kind, router, version]);

  useEffect(() => {
    if (seenHref) void markPageSeen(seenHref);
  }, [seenHref, version]);

  return null;
}
