"use client";

import { LoadError } from "@/components/load-error";

/** For everything outside the frame: the login, the public pages, and the frame itself. */
export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-160 px-4 py-8 md:px-8 md:py-16">
      <LoadError />
    </main>
  );
}
