import { readdirSync, readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { MESSAGE_KEYS } from "./notification-text";
import messages from "../../../messages/id.json" with { type: "json" };

it("has a sentence for every message that the migrations send", () => {
  const folder = "supabase/migrations";
  const sql = readdirSync(folder)
    .map((name) => readFileSync(`${folder}/${name}`, "utf8"))
    .join("\n");
  const sent = MESSAGE_KEYS.filter(
    (key) => sql.includes(`'${key}'`) || (key.startsWith("krs_") && sql.includes("'krs_' ||")),
  );
  expect(sent).toEqual([...MESSAGE_KEYS]);
  // The first text in each call, such as perform public.notify_students(id, 'scores_published', ...).
  const calls = [...sql.matchAll(/perform public\.notify_\w+\([^']*'([a-z_]+)'/g)].map((match) => match[1]!);
  expect(calls.length).toBeGreaterThanOrEqual(7);
  for (const key of calls) if (key !== "krs_") expect(MESSAGE_KEYS as readonly string[]).toContain(key);
  expect(Object.keys(messages.notifications.messages).sort()).toEqual([...MESSAGE_KEYS, "unknown"].sort());
});
