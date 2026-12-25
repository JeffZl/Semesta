import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { pickNames } from "@/lib/demo/names";
import { createRandom } from "@/lib/demo/random";

import { Avatar, Person } from "./avatar";

const draw = (name: string) => renderToStaticMarkup(<Avatar name={name} />);

describe("Avatar", () => {
  it("draws the same picture for the same name, hidden from screen readers", () => {
    expect(draw("Raka Pratama")).toBe(draw("Raka Pratama"));
    expect(draw("Raka Pratama")).toContain('aria-hidden="true"');
  });

  it("gives a class full of people different pictures", () => {
    const names = pickNames(createRandom(1), 80);
    expect(new Set(names.map(draw)).size).toBeGreaterThan(70);
  });

  it("shows a second line only when there is one", () => {
    expect(renderToStaticMarkup(<Person name="Raka" detail="2410001" />)).toContain("2410001");
    expect(renderToStaticMarkup(<Person name="Raka" detail={null} />).match(/<span/g)).toHaveLength(2);
  });
});
