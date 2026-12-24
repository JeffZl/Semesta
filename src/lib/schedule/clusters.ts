import type { Block } from "./layout";

/** Puts blocks that overlap into one group, so a small grid can show a clash as a single block. */
export function overlappingGroups<T extends Block>(blocks: readonly T[]): (Block & { items: T[] })[] {
  const groups: (Block & { items: T[] })[] = [];
  for (const block of [...blocks].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const last = groups.at(-1);
    if (last && block.start < last.end) {
      last.items.push(block);
      last.end = Math.max(last.end, block.end);
    } else {
      groups.push({ start: block.start, end: block.end, items: [block] });
    }
  }
  return groups;
}
