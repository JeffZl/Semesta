export type Option = { value: string; label: string };

export type FieldName =
  | "code"
  | "nameId"
  | "nameEn"
  | "nameZh"
  | "facultyId"
  | "degree"
  | "registrationFee"
  | "feePerSks"
  | "firstYear"
  | "term"
  | "startsOn"
  | "endsOn"
  | "krsOpensOn"
  | "krsLastDay"
  | "programId"
  | "sks"
  | "recommendedSemester"
  | "isRequired"
  | "kind"
  | "courseId"
  | "requiredCourseId"
  | "semesterId"
  | "lecturerId"
  | "section"
  | "capacity"
  | "weekday"
  | "secondWeekday"
  | "startTime"
  | "endTime"
  | "room"
  | "fullName"
  | "number"
  | "entryYear"
  | "advisorId";

export type Field = {
  name: FieldName;
  type: "text" | "number" | "date" | "time" | "select";
  options?: readonly Option[];
  hint?: "translation" | "firstYear" | "monday" | "secondDay" | "thesis" | "fakePerson" | "earlier";
  isOptional?: boolean;
  isHalf?: boolean;
  lang?: string;
};

/** Every stored name has the same three fields. Indonesian is required. */
export const NAME_FIELDS: readonly Field[] = [
  { name: "nameId", type: "text", lang: "id" },
  { name: "nameEn", type: "text", lang: "en", hint: "translation" },
  { name: "nameZh", type: "text", lang: "zh-Hans", hint: "translation" },
];

/** Empty text for every field, so the form starts with controlled values. */
export const emptyValues = (fields: readonly Field[], start: Record<string, string> = {}): Record<string, string> => ({
  ...Object.fromEntries(fields.map(({ name }) => [name, ""])),
  ...start,
});
