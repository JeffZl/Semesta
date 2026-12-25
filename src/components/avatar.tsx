import { cn } from "@/lib/utils";

/**
 * A drawn portrait instead of a photo, because everyone here is made up. The name decides how it looks, so a person
 * has the same picture on every page and nothing is stored. The drawings say nothing about gender on purpose.
 * These are the colors of a picture, so they are the same in both themes.
 */
const BACKGROUNDS = ["#d6e4dc", "#dfe3ee", "#efe2d0", "#e7dcea", "#d5e6ea", "#ebe6cd"] as const;
const SKINS = ["#f1cba8", "#e0ab80", "#c98d62", "#a86f48", "#855335"] as const;
const HAIRS = ["#1f1a17", "#33241b", "#4b3022", "#2a2a33", "#6a4a30"] as const;
const SHIRTS = ["#14532d", "#1e4a7a", "#8a4b1f", "#6b3a5b", "#33555c", "#5b5a2f"] as const;
const FEATURES = "#2b1d14";

/** Behind and in front of the face. */
const STYLES: readonly { back?: string; front: string }[] = [
  {
    front:
      "M11.6 18.5C10.4 9.4 14.2 6 20 6s9.6 3.4 8.4 12.5c-.8-3.6-1.7-5.4-2.9-6.6-3.2 1-7.8 1-11 0-1.2 1.2-2.1 3-2.9 6.6z",
  },
  {
    front:
      "M11.6 18.5C10 9 14.5 5.5 21 5.8c5.4.2 8.6 4.2 7.4 12.7-.7-3-1.5-4.8-2.6-6-4 .3-7.8-.600-10.3-2.5-.6 3.4-2 5.9-3.9 8.5z",
  },
  {
    back: "M10.5 27C8.5 13 12 5.8 20 5.8S31.5 13 29.5 27z",
    front: "M12 17.5C11.8 10 15 7 20 7s8.2 3 8 10.5c-1.2-2.3-2.3-4-3.3-5-2.9.9-6.5.9-9.4 0-1 1-2.1 2.7-3.3 5z",
  },
  {
    back: "M9.5 34C9.5 14 11.5 5.6 20 5.6S30.5 14 30.5 34z",
    front: "M12 18C11.7 10 15 7 20 7s8.3 3 8 11c-1.5-4.5-4-7-8-8-4 1-6.5 3.5-8 8z",
  },
  {
    back: "M20 1.8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z",
    front: "M11.8 17.5C11 9.5 14.5 6.4 20 6.4s9 3.1 8.2 11.1c-1.2-3.4-3.6-6-8.2-6s-7 2.6-8.2 6z",
  },
  {
    front:
      "M13 16.5a3 3 0 0 1-1.7-4.6 3.2 3.2 0 0 1 3-4.4 3.6 3.6 0 0 1 5.7-1.7 3.6 3.6 0 0 1 5.7 1.7 3.2 3.2 0 0 1 3 4.4 3 3 0 0 1-1.7 4.6c-.6-2.4-1.5-3.7-2.6-4.4-3 .9-5.8.9-8.8 0-1.1.7-2 2-2.6 4.4z",
  },
];

/** The same number for the same name, on the server and in every browser. */
function hash(text: string): number {
  let value = 2166136261;
  for (const character of text) value = Math.imul(value ^ character.codePointAt(0)!, 16777619);
  value ^= value >>> 15;
  value = Math.imul(value, 2246822507);
  return (value ^ (value >>> 13)) >>> 0;
}

/** Always next to the name, so screen readers skip it. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const seed = hash(name);
  // Each part uses its own digits of the number, so two people rarely share all of them.
  const style = STYLES[seed % STYLES.length]!;
  const skin = SKINS[Math.floor(seed / 7) % SKINS.length];
  const hair = HAIRS[Math.floor(seed / 97) % HAIRS.length];
  const shirt = SHIRTS[Math.floor(seed / 1009) % SHIRTS.length];
  const background = BACKGROUNDS[Math.floor(seed / 10007) % BACKGROUNDS.length];
  return (
    <svg
      aria-hidden
      data-slot="avatar"
      viewBox="0 0 40 40"
      className={cn("size-9 shrink-0 rounded-md", className)}
      style={{ background }}
    >
      {style.back ? <path d={style.back} fill={hair} /> : null}
      <path d="M5.5 40c0-7.5 5.5-11 14.5-11s14.5 3.5 14.5 11z" fill={shirt} />
      <path d="M16.5 23h7v6.5a3.5 3 0 0 1-7 0z" fill={skin} />
      <path d="M16.5 26.5c2 1.5 5 1.5 7 0v1c-2 1.5-5 1.5-7 0z" fill={FEATURES} opacity="0.18" />
      <ellipse cx="20" cy="18" rx="7.6" ry="8.6" fill={skin} />
      <path d={style.front} fill={hair} />
      <circle cx="17" cy="18.8" r="0.9" fill={FEATURES} />
      <circle cx="23" cy="18.8" r="0.9" fill={FEATURES} />
      <path d="M17.6 22.4q2.4 1.9 4.8 0" fill="none" stroke={FEATURES} strokeWidth="0.9" strokeLinecap="round" />
    </svg>
  );
}

type PersonProps = {
  name: string;
  /** A second line, such as the NIM. */ detail?: string | null;
  children?: React.ReactNode;
};

/** A picture and a name, for lists of people. */
export function Person({ name, detail, children }: PersonProps) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {children ?? name}
        {detail ? <span className="block text-sm font-normal text-muted-foreground tabular-nums">{detail}</span> : null}
      </span>
    </span>
  );
}
