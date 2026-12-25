"use client";

import { SendHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { closeWithPage } from "@/components/use-saving";
import type { LearningError, LearningResult } from "@/features/learning/schemas";

import { LONGEST_POST } from "./schemas";

type Props = {
  label: string;
  submit: string;
  /** In a chat, Enter sends on a computer. On a phone it always starts a new line. */
  isChat?: boolean;
  action: (body: string) => Promise<LearningResult>;
};

/** A text box and its button. The text stays when sending fails. */
export function PostForm({ label, submit, isChat = false, action }: Props) {
  const t = useTranslations("discussion");
  const errors = useTranslations("errors.learning");
  const form = useRef<HTMLFormElement>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<LearningError>();
  const [isPending, startTransition] = useTransition();

  const send = () => {
    if (isPending) return;
    startTransition(async () => {
      const result = await action(text);
      setError(result.ok ? undefined : result.code);
      if (result.ok) closeWithPage(() => setText(""));
    });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // While Chinese is being typed, Enter chooses a character.
    if (!isChat || event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;
    event.preventDefault();
    form.current?.requestSubmit();
  };

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <FormField label={label} error={error ? errors(error) : null}>
        {(field) => (
          <Textarea
            {...field}
            value={text}
            readOnly={isPending}
            maxLength={LONGEST_POST}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
          />
        )}
      </FormField>
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          {isChat ? <span className="hidden pointer-fine:inline">{t("enterHint")}</span> : null}
        </p>
        <Button type="submit" disabled={isPending}>
          <SendHorizontal aria-hidden />
          {isPending ? t("sending") : submit}
        </Button>
      </div>
    </form>
  );
}
