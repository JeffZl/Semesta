import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { LOCALES } from "./locales";

type Tree = { [key: string]: string | Tree };

const DIRECTORY = new URL("../../messages/", import.meta.url);

function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const entries = Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[`${prefix}${key}`, value] as const] : [...flatten(value, `${prefix}${key}.`)],
  );
  return new Map(entries);
}

const load = (locale: string) => flatten(JSON.parse(readFileSync(new URL(`${locale}.json`, DIRECTORY), "utf8")));
/** A placeholder is followed by "}" or by a type, as in {days, plural, ...}. Words inside a plural form are not. */
const placeholders = (text: string) =>
  [
    ...new Set(
      [...text.matchAll(/\{\s*(\w+)\s*(?:\}|,\s*(?:plural|select|selectordinal|number|date|time)\b)/g)].map(
        (match) => match[1],
      ),
    ),
  ].sort();

describe("messages", () => {
  const reference = load("id");

  it("has exactly one file per language", () => {
    expect(readdirSync(DIRECTORY).sort()).toEqual(LOCALES.map((locale) => `${locale}.json`).sort());
  });

  it.each(LOCALES)("%s has the same keys as id", (locale) => {
    expect([...load(locale).keys()].sort()).toEqual([...reference.keys()].sort());
  });

  it.each(LOCALES)("%s has no empty text and the same placeholders as id", (locale) => {
    for (const [key, text] of load(locale)) {
      expect(text.trim(), key).not.toBe("");
      expect(placeholders(text), key).toEqual(placeholders(reference.get(key) ?? ""));
    }
  });
});
