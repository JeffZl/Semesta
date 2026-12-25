"use client";

import { useEffect } from "react";

import { readConversation } from "./actions";

/** The messages on the screen are read as soon as the page shows them. */
export function MarkRead({ personId, until }: { personId: string; until: string }) {
  useEffect(() => {
    void readConversation(personId, until);
  }, [personId, until]);
  return null;
}
