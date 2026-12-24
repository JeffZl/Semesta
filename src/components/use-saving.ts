"use client";

import { startTransition, useTransition, type FormEvent } from "react";

/**
 * Runs a form's save and stays busy until the page shows the new data. Close the dialog with
 * `closeWithPage`, so that both change at once and a dialog opened again never holds old values.
 */
export function useSaving() {
  const [isSaving, start] = useTransition();
  const onSubmit = (save: (event: FormEvent) => Promise<unknown>) => (event: FormEvent) => {
    event.preventDefault();
    start(async () => {
      await save(event);
    });
  };
  return { isSaving, onSubmit };
}

export const closeWithPage = (close: () => void) => startTransition(close);
