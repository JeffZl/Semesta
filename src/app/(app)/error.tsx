"use client";

import { LoadError } from "@/components/load-error";

/** Inside the frame, so the navigation stays usable. */
export default function ErrorPage() {
  return <LoadError />;
}
