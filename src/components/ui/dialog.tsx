"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;

type ContentProps = React.ComponentProps<typeof DialogPrimitive.Content> & { closeLabel: string };

/** Fills a phone from the bottom, and is centered on wider screens. */
function DialogContent({ className, closeLabel, children, ...props }: ContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40" />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        aria-describedby={undefined}
        className={cn(
          "fixed z-50 flex flex-col gap-4 overflow-y-auto border bg-popover p-4 text-popover-foreground shadow-lg outline-none",
          "max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[calc(100dvh-2rem)] max-md:rounded-t-md",
          "md:top-1/2 md:left-1/2 md:max-h-[calc(100dvh-4rem)] md:w-full md:max-w-xl md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-md md:p-6",
          className,
        )}
        {...props}
      >
        {children}
        <DialogPrimitive.Close asChild>
          <Button variant="ghost" size="icon" aria-label={closeLabel} className="absolute top-2 right-2">
            <X aria-hidden />
          </Button>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn("pr-12 text-lg font-bold", className)} {...props} />;
}

export { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger };
