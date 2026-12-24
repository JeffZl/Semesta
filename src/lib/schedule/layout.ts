/** A piece of a day, in minutes since midnight. */
export type Block = { start: number; end: number };
export type Placed<T> = T & { lane: number; lanes: number };

const DAY_MINUTES = 24 * 60;
const EARLIEST_HOUR = 7;
const LATEST_HOUR = 18;

/** The whole hours a grid must show: a normal school day, or more when something falls outside it. */
export function visibleHours(blocks: readonly Block[]): { from: number; to: number } {
  return blocks.reduce(
    ({ from, to }, { start, end }) => ({
      from: Math.min(from, Math.floor(start / 60)),
      to: Math.max(to, Math.ceil(Math.min(end, DAY_MINUTES) / 60)),
    }),
    { from: EARLIEST_HOUR, to: LATEST_HOUR },
  );
}

/** Puts overlapping blocks side by side. Blocks that overlap nothing keep the full width. */
export function placeSideBySide<T extends Block>(blocks: readonly T[]): Placed<T>[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || a.end - b.end);
  const result: Placed<T>[] = [];
  let group: Placed<T>[] = [];
  let groupEnd = -1;

  const closeGroup = () => {
    const lanes = Math.max(0, ...group.map(({ lane }) => lane + 1));
    result.push(...group.map((block) => ({ ...block, lanes })));
    group = [];
  };

  for (const block of sorted) {
    if (block.start >= groupEnd) closeGroup();
    const busy = new Set(group.filter(({ end }) => end > block.start).map(({ lane }) => lane));
    let lane = 0;
    while (busy.has(lane)) lane += 1;
    group.push({ ...block, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, block.end);
  }
  closeGroup();
  return result;
}
