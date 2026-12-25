"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Person } from "@/components/avatar";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { localized } from "@/i18n/localized";

import type { Contact } from "./queries";

/** Everyone this person may write to, narrowed down by typing. */
export function ContactList({ role, contacts }: { role: "student" | "lecturer"; contacts: readonly Contact[] }) {
  const t = useTranslations("messages");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const shown = contacts.filter(({ name }) => name.toLowerCase().includes(wanted));

  return (
    <div className="flex flex-col gap-4">
      <FormField label={t("find")}>
        {(field) => (
          <Input
            type="search"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            {...field}
          />
        )}
      </FormField>
      <p role="status" className="text-sm text-muted-foreground">
        {t("found", { count: shown.length })}
      </p>
      {shown.length > 0 ? (
        <ul className="divide-y rounded-md border bg-surface">
          {shown.map((person) => (
            <li key={person.id}>
              <Link
                href={`/${role}/messages/${person.id}`}
                className="flex min-h-14 items-center rounded-md px-4 py-2 hover:bg-accent"
              >
                <Person name={person.name}>
                  {person.name}
                  <span className="block text-sm text-muted-foreground">
                    {t(`relations.${person.relation}`, {
                      course: localized(person.course, locale),
                      section: person.section ?? "",
                    })}
                  </span>
                </Person>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
