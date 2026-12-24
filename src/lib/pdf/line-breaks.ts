const CJK = /[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;
/** Closing marks stay with the character before them, and opening marks with the one after. */
const NO_LINE_START = /[，。、；：！？）》」』】”’]/;
const NO_LINE_END = /[（《「『【“‘]/;

/** Chinese has no spaces, so a line may break between any two characters. Other words stay whole. */
export function breakWord(word: string | null): string[] {
  if (!word || !CJK.test(word)) return [word ?? ""];
  const parts: string[] = [];
  for (const character of word) {
    const last = parts.at(-1);
    const previous = last?.at(-1);
    const staysTogether =
      previous !== undefined &&
      ((!CJK.test(character) && !CJK.test(previous) && !NO_LINE_START.test(previous)) ||
        NO_LINE_START.test(character) ||
        NO_LINE_END.test(previous));
    if (staysTogether) parts[parts.length - 1] = last + character;
    else parts.push(character);
  }
  return parts;
}
