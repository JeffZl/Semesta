export type SearchResult = {
  id: string;
  group: "classes" | "people";
  title: string;
  /** What tells two results with the same name apart. */
  detail: string;
  href: string;
};

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 100;
