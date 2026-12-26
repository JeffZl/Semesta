import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

export const TEST_EMAIL = "test-db-";
export const TEST_CODE = "TEST-";

type Result = { error: { message: string } | null };
const check = ({ error }: Result) => {
  if (error) throw new Error(`Cleaning up failed: ${error.message}`);
};

/**
 * Removes the rows that database tests made, found by their test marker. Runs before and after the
 * tests, so an interrupted run leaves nothing behind for long. Demo data is never touched.
 */
export async function removeTestRows(server: SupabaseClient<Database>, codePattern = `${TEST_CODE}%`) {
  const idsOf = async (query: PromiseLike<{ data: { id: string }[] | null; error: { message: string } | null }>) => {
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => row.id);
  };

  const faculties = await idsOf(server.from("faculties").select("id").like("code", codePattern).eq("is_demo", false));
  const programs = await idsOf(server.from("study_programs").select("id").in("faculty_id", faculties));
  const profiles = await idsOf(server.from("profiles").select("id").like("email", `${TEST_EMAIL}%`));
  const { data: classes, error } = await server
    .from("classes")
    .select("id, semester_id, courses!inner(study_program_id)")
    .in("courses.study_program_id", programs);
  if (error) throw new Error(error.message);
  const classIds = classes.map((row) => row.id);

  check(await server.from("notifications").delete().in("profile_id", profiles));
  check(await server.from("audit_logs").delete().in("actor_id", profiles));
  // Messages go with the conversation, and answers with the question.
  check(await server.from("conversations").delete().in("first_id", profiles));
  check(await server.from("conversations").delete().in("second_id", profiles));
  check(await server.from("discussion_posts").delete().in("author_id", profiles));
  check(await server.from("announcements").delete().in("author_id", profiles));
  check(await server.from("announcements").delete().in("study_program_id", programs));
  // Seats go with the wisuda.
  check(await server.from("ceremonies").delete().like("location", codePattern).eq("is_demo", false));
  // Registrations go with the event.
  check(await server.from("events").delete().like("title", codePattern).eq("is_demo", false));
  check(await server.from("event_registrations").delete().in("profile_id", profiles));
  for (const bucket of [
    "materials",
    "submissions",
    "leave-letters",
    "theses",
    "internships",
    "event-posters",
    "activity-proofs",
  ]) {
    const uploads = await server.from("file_uploads").select("path").eq("bucket", bucket).in("profile_id", profiles);
    if (uploads.error) throw new Error(uploads.error.message);
    const paths = uploads.data.map((row) => row.path);
    if (paths.length > 0) check(await server.storage.from(bucket).remove(paths));
  }
  check(await server.from("file_uploads").delete().in("profile_id", profiles));
  const students = await idsOf(server.from("students").select("id").in("study_program_id", programs));
  // Parents that a test added through link_parent have no test email.
  const links = await server.from("parent_links").select("parent_profile_id").in("student_id", students);
  if (links.error) throw new Error(links.error.message);
  const parents = links.data.map((row) => row.parent_profile_id);
  check(await server.from("parent_links").delete().in("student_id", students));
  check(await server.from("profiles").delete().in("id", parents).like("email", "ortu-%").eq("is_demo", false));
  check(await server.from("student_semesters").delete().in("student_id", students));
  // Appeals and internships go with the enrollment.
  check(await server.from("service_requests").delete().in("student_id", students));
  check(await server.from("consultation_slots").delete().in("student_id", students));
  // Lines, numbers, and payments go with the bill.
  check(await server.from("bills").delete().in("student_id", students));
  // Supervisors, meetings, and defenses go with the thesis.
  check(await server.from("theses").delete().in("student_id", students));
  const krs = await idsOf(server.from("krs").select("id").in("student_id", students));
  check(await server.from("krs_items").delete().in("krs_id", krs));
  check(await server.from("krs").delete().in("id", krs));
  const enrollments = await idsOf(server.from("enrollments").select("id").in("class_id", classIds));
  check(await server.from("grades").delete().in("enrollment_id", enrollments));
  check(await server.from("enrollments").delete().in("class_id", classIds));
  check(await server.from("class_sessions").delete().in("class_id", classIds));
  check(await server.from("class_meetings").delete().in("class_id", classIds));
  check(await server.from("classes").delete().in("id", classIds));
  // Vacancies of a class go with the class.
  check(await server.from("assistant_vacancies").delete().like("unit", codePattern));
  // Applications go with the student, and then nothing holds the scholarship.
  check(await server.from("students").delete().in("study_program_id", programs));
  check(await server.from("scholarships").delete().like("title", codePattern).eq("is_demo", false));
  const lecturers = await idsOf(server.from("lecturers").select("id").in("faculty_id", faculties));
  check(await server.from("consultation_slots").delete().in("lecturer_id", lecturers));
  check(await server.from("lecturers").delete().in("faculty_id", faculties));
  const courses = await idsOf(server.from("courses").select("id").in("study_program_id", programs));
  check(await server.from("course_prerequisites").delete().in("course_id", courses));
  check(await server.from("courses").delete().in("study_program_id", programs));
  const semesters = classes.map((row) => row.semester_id);
  check(await server.from("semesters").delete().in("id", semesters).eq("is_demo", false));
  check(await server.from("study_programs").delete().in("id", programs));
  check(await server.from("faculties").delete().in("id", faculties));

  check(await server.from("profiles").delete().in("id", profiles));
  const { data: logins, error: loginError } = await server.auth.admin.listUsers({ perPage: 1000 });
  if (loginError) throw loginError;
  const mine = logins.users.filter((user) => user.email?.startsWith(TEST_EMAIL));
  for (const result of await Promise.all(mine.map((user) => server.auth.admin.deleteUser(user.id)))) check(result);
  return { logins: mine.length, classes: classIds.length, faculties: faculties.length };
}
