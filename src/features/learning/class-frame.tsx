import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

/** An assistant is a student who helps a class they do not take. */
export type ClassRole = "student" | "assistant" | "lecturer" | "admin";

/** Where the pages of a class live. Admins reach them from the class they manage. */
export const classPath = (role: ClassRole, classId: string) =>
  role === "admin"
    ? `/admin/classes/${classId}/learning`
    : role === "assistant"
      ? `/student/assistants/${classId}`
      : `/${role}/classes/${classId}`;

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Button asChild variant="ghost" className="-ml-3 self-start px-3">
      <Link href={href}>
        <ChevronLeft aria-hidden />
        {children}
      </Link>
    </Button>
  );
}
