/** The first and the last name, without titles such as "Dr." and "M.Kom.". */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => word && !/\.,?$/.test(word));
  return [words[0], words.length > 1 ? words.at(-1) : undefined].map((word) => word?.[0]?.toUpperCase() ?? "").join("");
}
