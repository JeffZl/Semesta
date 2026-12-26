import "server-only";

import { cache } from "react";

import { getActiveSemester, lecturerNames } from "@/features/schedule/queries";
import { cumulativeGpa, passedSks, previousGpa } from "@/lib/academic/grades";
import { SHORT_SEMESTER_SKS, sksLimit } from "@/lib/academic/krs";
import type { Tables } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

import type { CourseNames, KrsStatus, OfferedClass, Result, SavedKrs } from "./types";

type Answer<T> = { data: T | null; error: { code: string } | null };
type Semester = Tables<"semesters">;

/** Row Level Security already limits every read. A failed read shows the error page. */
function read<T>({ data, error }: Answer<T>): T {
  if (error || data === null) throw new Error(`Could not read KRS data: ${error?.code ?? "empty"}`);
  return data;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const isKrsOpen = (semester: Pick<Semester, "krs_opens_at" | "krs_closes_at">, now: Date) =>
  new Date(semester.krs_opens_at) <= now && now < new Date(semester.krs_closes_at);

/** The classes of one study program in one semester, with this student's place in the queues. */
async function getOffer(semesterId: string, student: Pick<Student, "id" | "study_program_id">) {
  const programId = student.study_program_id;
  const supabase = await createServerSupabase();
  const [classes, seats, prerequisites, courses, totals, places] = await Promise.all([
    supabase
      .from("classes")
      .select(
        `id, course_id, section, capacity, lecturer_id,
         courses!inner(code, name, sks, is_required, kind, recommended_semester, study_program_id),
         class_meetings(weekday, start_time, end_time, room), class_syllabi(published_at)`,
      )
      .eq("semester_id", semesterId)
      .eq("courses.study_program_id", programId)
      .order("section"),
    supabase.rpc("class_seats", { p_semester_id: semesterId }),
    supabase.from("course_prerequisites").select("course_id, required_course_id"),
    supabase.from("courses").select("id, name").eq("study_program_id", programId),
    supabase.rpc("waitlist_totals", { p_semester_id: semesterId }),
    supabase.rpc("student_waitlist", { p_student_id: student.id }),
  ]);

  const found = read(classes);
  const taken = new Map(read(seats).map((row) => [row.class_id, row.taken]));
  const waiting = new Map(read(totals).map((row) => [row.class_id, row.waiting]));
  const place = new Map(read(places).map((row) => [row.class_id, row.place]));
  const required = read(prerequisites);
  const lecturers = await lecturerNames([...new Set(found.map((row) => row.lecturer_id))]);
  const names: CourseNames = Object.fromEntries(read(courses).map(({ id, name }) => [id, name]));

  const offer = found
    // A class started for the demo has no weekly time, so nobody can choose it.
    .filter((row) => row.courses.kind !== "regular" || row.class_meetings.length > 0)
    .map((row): OfferedClass => ({
      id: row.id,
      courseId: row.course_id,
      code: row.courses.code,
      name: row.courses.name,
      section: row.section,
      sks: row.courses.sks,
      isRequired: row.courses.is_required,
      kind: row.courses.kind,
      recommendedSemester: row.courses.recommended_semester,
      hasSyllabus: Boolean(row.class_syllabi?.published_at),
      lecturerName: lecturers.get(row.lecturer_id) ?? "",
      requires: required.flatMap((rule) => (rule.course_id === row.course_id ? [rule.required_course_id] : [])),
      meetings: row.class_meetings.map((meeting) => ({
        weekday: meeting.weekday,
        startTime: meeting.start_time.slice(0, 5),
        endTime: meeting.end_time.slice(0, 5),
      })),
      room: row.class_meetings[0]?.room ?? null,
      capacity: row.capacity,
      taken: taken.get(row.id) ?? 0,
      waiting: waiting.get(row.id) ?? 0,
      place: place.get(row.id) ?? null,
    }))
    .sort((a, b) => a.code.localeCompare(b.code) || a.section.localeCompare(b.section));
  return { offer, names };
}

async function getResults(studentId: string): Promise<Result[]> {
  const supabase = await createServerSupabase();
  return read(await supabase.rpc("student_record", { p_student_id: studentId })).map((row) => ({
    courseId: row.course_id,
    code: row.code,
    name: row.name,
    sks: row.sks,
    points: Number(row.points),
    letter: row.letter,
    semesterStartsOn: row.starts_on,
    isShort: row.term === "antara",
    term: row.term,
    year: row.academic_year,
  }));
}

async function getSavedKrs(studentId: string, semesterId: string): Promise<SavedKrs | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("krs")
    .select("id, status, submitted_at, reviewed_at, note, krs_items(class_id)")
    .eq("student_id", studentId)
    .eq("semester_id", semesterId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the KRS: ${error.code}`);
  return (
    data && {
      id: data.id,
      status: data.status,
      classIds: data.krs_items.map((item) => item.class_id),
      submittedAt: data.submitted_at,
      reviewedAt: data.reviewed_at,
      note: data.note,
    }
  );
}

type Student = Pick<Tables<"students">, "id" | "nim" | "study_program_id" | "advisor_id" | "entry_year" | "status">;
const STUDENT_COLUMNS = "id, nim, study_program_id, advisor_id, entry_year, status" as const;

/** Everything the KRS pages show about one student in the active semester. */
async function getKrsOf(student: Student) {
  const semester = await getActiveSemester();
  if (!semester) return null;
  const [{ offer, names }, results, krs, advisors] = await Promise.all([
    getOffer(semester.id, student),
    getResults(student.id),
    getSavedKrs(student.id, semester.id),
    lecturerNames(student.advisor_id ? [student.advisor_id] : []),
  ]);
  const ips = previousGpa(results, semester.starts_on);
  const isShort = semester.term === "antara";
  return {
    student,
    semester,
    offer,
    names,
    results,
    krs,
    advisorName: student.advisor_id ? (advisors.get(student.advisor_id) ?? null) : null,
    ips,
    ipk: cumulativeGpa(results),
    passed: passedSks(results),
    isShort,
    limit: isShort ? SHORT_SEMESTER_SKS : sksLimit(ips),
  };
}

export async function getOwnKrs(profileId: string) {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("students")
    .select(STUDENT_COLUMNS)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the student: ${error.code}`);
  return data && getKrsOf(data);
}

/** For the advisor and admins. Row Level Security hides every other student. */
export async function getStudentKrs(studentId: string) {
  if (!UUID.test(studentId)) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.from("students").select(STUDENT_COLUMNS).eq("id", studentId).maybeSingle();
  if (error) throw new Error(`Could not read the student: ${error.code}`);
  return data && getKrsOf(data);
}

export type KrsRow = {
  studentId: string;
  name: string;
  nim: string;
  programId: string;
  status: KrsStatus | null;
  sks: number;
};

async function withKrs(students: Omit<KrsRow, "status" | "sks">[]): Promise<KrsRow[]> {
  const semester = await getActiveSemester();
  if (!semester) return students.map((student) => ({ ...student, status: null, sks: 0 }));
  const supabase = await createServerSupabase();
  const saved = read(
    await supabase
      .from("krs")
      .select("student_id, status, krs_items(classes(courses(sks)))")
      .eq("semester_id", semester.id),
  );
  const byStudent = new Map(saved.map((row) => [row.student_id, row]));
  return students.map((student) => {
    const krs = byStudent.get(student.studentId);
    return {
      ...student,
      status: krs?.status ?? null,
      sks: krs?.krs_items.reduce((sum, item) => sum + item.classes.courses.sks, 0) ?? 0,
    };
  });
}

/** The active students this lecturer advises, with their KRS. */
export const getAdvisees = cache(async (): Promise<KrsRow[]> => {
  const supabase = await createServerSupabase();
  const students = read(await supabase.rpc("my_advisees"));
  return withKrs(
    students
      .filter(({ status }) => status === "active")
      .map((row) => ({
        studentId: row.student_id,
        name: row.full_name,
        nim: row.nim,
        programId: row.study_program_id,
      })),
  );
});

/** Every active student with their KRS. For admins. */
export const getAllKrs = cache(async (): Promise<KrsRow[]> => {
  const supabase = await createServerSupabase();
  const students = read(
    await supabase
      .from("students")
      .select("id, nim, study_program_id, profiles!inner(full_name)")
      .eq("status", "active")
      .order("nim"),
  );
  return withKrs(
    students.map((row) => ({
      studentId: row.id,
      name: row.profiles.full_name,
      nim: row.nim,
      programId: row.study_program_id,
    })),
  );
});

/** The state of the signed-in student's own KRS, for the home page. */
export async function getOwnKrsStatus(profileId: string, semesterId: string): Promise<KrsStatus | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("krs")
    .select("status, students!inner(profile_id)")
    .eq("semester_id", semesterId)
    .eq("students.profile_id", profileId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the KRS: ${error.code}`);
  return data?.status ?? null;
}

export async function getStudentName(studentId: string, role: "lecturer" | "admin"): Promise<string> {
  const people = role === "admin" ? await getAllNames(studentId) : await getAdviseeNames();
  return people.get(studentId) ?? "";
}
async function getAdviseeNames() {
  const supabase = await createServerSupabase();
  return new Map(read(await supabase.rpc("my_advisees")).map((row) => [row.student_id, row.full_name]));
}
async function getAllNames(studentId: string) {
  const supabase = await createServerSupabase();
  const found = read(await supabase.from("students").select("id, profiles!inner(full_name)").eq("id", studentId));
  return new Map(found.map((row) => [row.id, row.profiles.full_name]));
}
