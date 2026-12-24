# Semesta

A university LMS and academic information system (web only, installable as a PWA).
It is a portfolio demo: no real university uses it and it must never hold real personal data.

## How to use this file
- Part 1 (Product): features, rules, permissions, pages, design
- Part 2 (Database): tables, RLS, demo data. Check before any schema or query change
- Part 3 (Roadmap): build order. Work on one phase at a time and tick items when done

## Stack
Next.js (App Router), TypeScript strict, Tailwind CSS, shadcn/ui, Supabase (Postgres, Auth, Storage),
React Hook Form + Zod, next-intl, Vitest, Playwright, Vercel. Package manager: pnpm.

Install current stable versions, then follow the docs for the installed version, not memory.

## Commands
Create these scripts in Phase 1 and keep this list accurate.
- `pnpm dev`: run locally
- `pnpm check`: typecheck + lint + unit tests. Must pass before a task is done
- `pnpm test:e2e`: Playwright
- `pnpm test:db`: RLS and database function tests, against the development project only
- `pnpm db:push`: apply new migrations to the linked Supabase cloud project
- `pnpm db:types`: generate Supabase types from the linked cloud project, after every migration
- `pnpm db:accounts`: create the demo login accounts and the owner account (safe to run twice)

## Supabase is cloud only
- Use the Supabase CLI linked to the cloud project. No local Supabase or Docker.
- Only the development project is linked. For the live demo project, name it explicitly and ask before each push.
- Every schema change is a migration file in `supabase/migrations/`, applied with `pnpm db:push`. Never change the schema in the dashboard.
- Show me the SQL and wait for approval before pushing a migration that drops or rewrites data.
- Never run `supabase db reset` against the cloud project.
- Database tests run against the development project, never the live demo project, and remove the rows they create.

## Structure
```
src/app/(auth)/          login
src/app/(app)/student/   student pages
src/app/(app)/lecturer/  lecturer pages
src/app/(app)/admin/     admin pages
src/app/(app)/parent/    parent pages (read-only, except simulated payment)
src/components/ui/       shadcn components
src/components/          shared components
src/features/<name>/     actions, queries, schemas, components per feature
src/lib/academic/        pure functions: GPA, SKS limit, attendance, clashes
src/lib/demo/            demo data generator
src/lib/supabase/        clients (browser, server, service role)
messages/                id.json, en.json, zh.json
supabase/migrations/     SQL migrations
```

## Code rules
- UI in Indonesian (default), English, and Simplified Chinese. Code, comments, table names, and routes in English.
- Never hardcode UI text. Add every string to all three files in `messages/` in the same change. See Part 1 (3.14).
- Server and database functions return error codes, not sentences. The UI translates them.
- Server Components by default; use client components only for interaction.
- Mutations go through Server Actions: validate with Zod, check the role, then write.
- Academic rules live in `src/lib/academic/` as pure functions with unit tests. Never repeat them in components.
- Store times as `timestamptz`; display in `Asia/Jakarta`. Pass `now` into date logic so it can be tested.
- Never edit a migration that has been applied. Add a new one.
- Use shadcn/ui first. Use theme variables, never hardcoded colors.
- Every page has loading, empty, and error states.
- Every page must work on phone, tablet, and desktop. Check at 360, 768, 1024, and 1440 px wide.

## Academic rules
- 16 sessions per class: 14 lectures, UTS at session 8, UAS at session 16.
- UAS needs at least 75% attendance over the 14 lectures, so at most 3 absences. Approved leave does not count as an absence.
- A course is passed with C or better. D and E are failed and must be retaken if the course is required.
- SKS limit uses the previous semester's IPS, maximum 24. The table and grade scale are in Part 1 (3.4 and 3.9).

## Security rules
- RLS is enabled on every table. Hiding a button is not a permission check.
- The service role key is server-only: never imported in client code, never prefixed `NEXT_PUBLIC_`.
- Students never write attendance, grades, or KRS status directly. These go through checked server functions.
- Files are in private buckets and served with short-lived signed URLs.

## Demo rules
- Demo features work only when `DEMO_MODE=true`, checked on the server.
- Generate and Reset are allowed only for `is_owner` profiles and the cron job, never the public demo accounts.
- Every demo row has `is_demo = true`. Reset deletes only those rows.
- Demo dates are always relative to today. Never hardcode one.
- Fake names and `@example.com` emails only.
- Payments are simulated. Never connect a payment gateway, use a real bank name or logo, or show a number that could receive money.

---

## Part 1: Product

### 1. Goal
Show a believable university system that a visitor can understand within two minutes, on a phone or laptop.
One university, several faculties and study programs. Portfolio demo, not for real use.

**Highlight feature:** QR attendance. Polish this more than anything else.

### 2. Roles
- **Student:** takes classes.
- **Lecturer:** teaches classes. Can also be a *dosen wali* (academic advisor) for assigned students, a *pembimbing* (thesis supervisor), a *penguji* (examiner), or the *koordinator skripsi* (the lecturer of the program's thesis class). These are duties, not separate roles.
- **Parent:** follows one or more linked students. Read-only, except for simulated payments.
- **Admin:** manages academic data.
- **Owner:** an admin with `is_owner`, the only person who can generate and reset demo data.

Accounts are created by admins. There is no public sign-up.

| Action | Student | Lecturer | Admin |
|---|---|---|---|
| View schedule | Own | Own classes | All |
| Materials | View enrolled | Manage own classes | View all |
| Assignments | Submit own | Manage and grade own classes | View all |
| Attendance | Check in, view own | Manage own classes | View all, correct with reason |
| Leave requests | Create own | Decide for own classes | View all |
| KRS | Create own | Approve own advisees | View all, set period |
| Final grades | View own, published only | Edit own classes until published | Reopen with reason |
| Skripsi | Manage own | Supervise, examine, or coordinate where assigned | View all, schedule sidang |
| Graduation | View own progress | View advisees | Confirm |
| Courses, classes, users, semesters | - | - | Manage |
| Events | Register | Register | Manage and check in |

### 3. Features

#### 3.1 Login
- Email and password.
- When `DEMO_MODE=true`: buttons "Coba sebagai Mahasiswa / Mahasiswa Tingkat Akhir / Orang Tua / Dosen / Admin" sign in with one click. Credentials stay on the server.

#### 3.2 Home ("Hari Ini")
- Student: next class with room or Join button, tasks due within 7 days, new announcements, attendance warnings.
- Lecturer: today's classes with "Mulai Presensi", work waiting to be graded, KRS and leave requests waiting.
- Parent: the selected child's attendance warnings, latest published grades, unpaid bills, and next classes.
- Admin: active semester, KRS progress, totals.

#### 3.3 Schedule
- Day and week views. The academic calendar has its own page (3.18).
- A session can be onsite or online, and can be rescheduled or cancelled. Changes notify enrolled students and are clearly labelled.
- Online sessions have a pasted Zoom or Meet link. "Gabung" is active from 15 minutes before the start until the end.

#### 3.4 KRS (course registration)
- Open only during the KRS period.
- From Phase 8, the semester's registration fee must be paid before a KRS can be submitted.
- Checks: SKS limit, prerequisites passed with C or better, seats left, no schedule clash. Show the exact reason a class cannot be taken.
- States: `draft` -> `submitted` -> `approved` or `rejected` (with a note, then editable again).
- Seats are reserved on submit and released on rejection. Two students must never get the same last seat.
- Approval creates the enrollments.

| Previous IPS | Maximum SKS |
|---|---|
| 3.00 or higher | 24 |
| 2.50 - 2.99 | 21 |
| 2.00 - 2.49 | 18 |
| 1.50 - 1.99 | 15 |
| Below 1.50 | 12 |
| First semester | 20 |

#### 3.5 Materials
- Grouped by session 1-16. File (max 20 MB) or link. Lecturers can keep a draft hidden.

#### 3.6 Assignments
- Title, instructions, deadline, attachment, and a switch for late submissions.
- Students upload a file and can replace it until the deadline. Late work is labelled.
- Lecturers give a score from 0 to 100 and feedback. Students see them after publishing.

#### 3.7 QR attendance
1. The lecturer opens attendance for a session. A large QR code appears and changes every 10 seconds.
2. The code holds the session ID, time window, and an HMAC signature made on the server.
3. The student scans it in the app. The server checks login, enrollment, that attendance is open, the signature, and that the window is the current or previous one.
4. The student is marked present, or late after 15 minutes. The lecturer's list updates live.
5. Closing attendance marks everyone left as absent.

- Checking in twice changes nothing.
- The lecturer can correct a status by hand. Each correction is logged.
- Statuses: present, late, excused, absent. Late counts as attended.
- Students see how many absences they have left.
- Known limit: a photo sent within about 20 seconds can still work. Explain this in the README. Optional later: location check for onsite classes.
- In demo mode, the student page has "Simulasikan Scan" so one person can test without two devices. It must call the same server check.

#### 3.8 Leave requests
- The student picks a session, gives a reason, and uploads a letter. The lecturer approves or rejects. Approval sets attendance to excused.

#### 3.9 Grades, KHS, transcript
- Default weights: assignments 30%, UTS 30%, UAS 40%. The lecturer can change them; they must total 100%.
- Publishing locks grades. Only an admin can reopen them, with a reason.
- KHS shows the semester with IPS. The transcript shows all semesters with IPK. Both export to PDF with a "DEMO" watermark.
- A retaken course counts once in the IPK, using the best grade.

| Score | Grade | Points |
|---|---|---|
| 85 - 100 | A | 4.0 |
| 80 - <85 | A- | 3.7 |
| 75 - <80 | B+ | 3.3 |
| 70 - <75 | B | 3.0 |
| 65 - <70 | B- | 2.7 |
| 60 - <65 | C+ | 2.3 |
| 55 - <60 | C | 2.0 |
| 40 - <55 | D | 1.0 |
| 0 - <40 | E | 0.0 |

#### 3.10 Exams
- Date, time, room, and seat number for UTS and UAS.
- Students below 75% attendance see that they cannot sit the UAS, and why.

#### 3.11 Events
- Seminars, workshops, and UKM activities: poster, speaker, place, quota, registration deadline.
- Check-in reuses the QR system. Attendees can download a PDF certificate with a public verification code, marked "DEMO".

#### 3.12 Announcements and notifications
- Announcements for a class, study program, or everyone.
- In-app notification list with unread count. Web push comes last; on iPhone it needs the app installed on the home screen.

#### 3.13 Extras (last phase)
- Global search with Ctrl/Cmd+K for classes, people, and pages.
- Course evaluation (EDOM): short anonymous survey required before viewing KHS. Lecturers see totals only, with at least 5 responses.
- Export schedule to a calendar file (`.ics`).
- History of grade and attendance changes for admins.

#### 3.14 Languages
- Indonesian (`id`, default), English (`en`), Simplified Chinese (`zh`). Labels in this document are the Indonesian originals.
- Language switcher on the login page and in the user menu, showing "Indonesia", "English", "中文".
- First visit follows the browser language, falling back to Indonesian. The choice is saved in a cookie, not the profile, because visitors share the demo accounts. No language prefix in URLs.
- **Translated:** all UI text, validation and error messages, notifications, emails if any, dates, numbers, and PDFs.
- **Stored in three languages:** names of faculties, study programs, and courses, and academic calendar titles.
- **Not translated:** anything people write, such as materials, assignments, announcements, events, and feedback. It stays in its original language.
- Keep KRS, KHS, SKS, IPS, IPK, UTS, and UAS as terms in every language, with a short explanation in English and Chinese (for example "KRS (Course Registration)").
- Chinese text needs its own font: Noto Sans SC, loaded only for `zh` and embedded in Chinese PDFs.
- Chinese translations should be checked by a fluent reader before the project is shown publicly.

#### 3.15 Failed courses and retakes
- Failing a course does not repeat the whole semester. The student takes only that course again, in a later semester when it is offered.
- KRS lists failed courses first, labelled "Wajib Mengulang". They count toward the SKS limit and follow the normal clash and capacity rules.
- A course passed with C or C+ can also be retaken to improve it. B- or better cannot.
- A retake is a full new enrollment: attendance, assignments, and exams start from zero.
- The best grade counts in the IPK and its SKS count once. The transcript shows the best grade; a history view shows every attempt.
- A failed grade counts in that semester's IPS, and in the IPK until a better grade replaces it.
- A failed prerequisite blocks the courses that need it. Show the student which ones.
- Students below 75% attendance cannot sit the UAS, so their UAS score is 0. The other scores still count.
- IPS below 2.00: warn the student and their advisor. Never expel anyone automatically.

#### 3.16 Skripsi
Skripsi is a 6 SKS course taken through KRS. It has no weekly sessions or QR attendance.

**Requirements:** at least 120 SKS passed, IPK 2.00 or higher, and Metodologi Penelitian passed.

1. **Judul:** the student submits a title, abstract, and preferred supervisor. The coordinator approves and assigns one or two supervisors, or returns it with a note.
2. **Bimbingan:** the student logs each meeting with a date, notes, and optional draft. The supervisor confirms it or asks for changes.
3. **Seminar proposal:** the coordinator records it as passed or to be repeated.
4. **Daftar sidang:** needs a passed seminar, at least 8 confirmed meetings, and approval from every supervisor.
5. **Sidang:** the admin sets the date, room or link, and two examiners. An examiner cannot be the student's supervisor, and nobody can have two sidang at once.
6. **Result:** supervisors 40% (averaged if two) and examiners 30% each, using the normal grade scale. Below C is failed and needs another sidang. Otherwise the panel chooses passed or passed with revisions.
7. **Final:** revisions are confirmed by the supervisor, the student uploads the final file, and the coordinator publishes the grade.

- Show progress as a timeline with the current step and what is needed next.
- If it is not finished by the end of the semester, the student registers for skripsi again and continues the same thesis. Unfinished semesters show "Dalam Proses" and are left out of the IPS and IPK.

#### 3.17 Graduation
- "Progres Kelulusan" shows SKS passed out of 144, required courses still missing, IPK, and skripsi status.
- Ready to graduate: 144 SKS passed, every required course passed, IPK 2.00 or higher, and skripsi published. The admin confirms, and the student becomes `graduated`.

#### 3.18 Academic calendar (Kalender Akademik)
- Own page for every role, with month and list views and a semester picker.
- Kinds: registration and payment, KRS, lectures, UTS, UAS, grade publishing, sidang, graduation, holidays. Each has a color and a text label.
- Highlights what is happening now and counts down to the next important date.
- Admins add and edit items. Everyone can download it as a PDF.

#### 3.19 Status Kuliah
- One row for every semester since the student entered: academic year, status, SKS taken, SKS passed, IPS, and IPK so far. Includes a small IPS and IPK chart.
- Statuses: Aktif, Cuti, Non-Aktif, Lulus, Mengundurkan Diri.
- An approved KRS sets Aktif. No approved KRS when the KRS period closes sets Non-Aktif. Admins set the others, with a reason.
- Cuti and Non-Aktif semesters have no IPS and do not change the IPK. The next SKS limit uses the last active semester.
- Download as PDF with a "DEMO" watermark. Students see their own, parents their children's, advisors their advisees', admins everyone's.

#### 3.20 Payments (Pembayaran), simulated
- Bills per semester: registration fee before KRS, then an SKS fee after approval (approved SKS x the program's rate). Discounts such as scholarships show as their own line.
- **Flow:** open a bill -> choose "Bank Demo A" or "Bank Demo B" -> get a dummy virtual account number with a 24-hour countdown -> press "Simulasikan Pembayaran" -> the bill is paid and a receipt is available as a PDF.
- Virtual account numbers always start with `0000`. Beside every number show: "DEMO - bukan nomor asli, jangan transfer".
- Bill statuses: unpaid, overdue, paid. An expired number can be replaced; the old one stops working.
- Paying twice must not create two payments.
- Students and parents can pay. Admins issue bills and see who has not paid.
- An overdue bill blocks only the next KRS. It never hides materials, attendance, or grades.

#### 3.21 Parents (Orang Tua)
- An admin links a parent to a student. Students can see who is linked to them. A parent with several children gets a child picker.
- **Can see:** schedule, attendance summary, published grades, KHS, transcript, status kuliah, graduation progress, skripsi step, bills, and the academic calendar.
- **Cannot see:** submitted files, lecturer feedback, leave letters and reasons, guidance notes, meeting links, or unpublished grades.
- **Cannot do:** anything on the student's behalf except pay a bill.
- Notified when grades are published, the absence limit is close, or a bill is due.

#### 3.22 Class analytics (Analitik Kelas)
A tab inside each of the lecturer's classes. It should answer "who needs help?" and "what was hard?", not just show charts.

- **Summary:** average attendance, average score, assignments submitted on time, students needing attention.
- **Perlu Perhatian:** a list of students, each with the exact reason and a button to send them a notification. A student is listed when any of these is true:
  - 2 or more absences (the limit is 3)
  - 2 or more missing assignments past the deadline
  - average published score below 55, after at least 2 scores
- **Attendance by session:** present, late, excused, and absent.
- **Scores by assignment and exam:** average, lowest, and highest, so a hard one stands out.
- **Grade distribution:** A to E, once final scores exist.
- **Materials:** how many enrolled students opened each one. Show counts only, never who did not open it.
- **Compare:** this class against other sections of the same course taught by the same lecturer.
- Export the student table to CSV.

Rules:
- Use plain rules with visible reasons. No hidden score and no AI prediction.
- Only the class's lecturer and admins can see it. Students and parents never see the "Perlu Perhatian" label.
- Show an empty state until there is enough data. Never draw a chart from one session.
- Every chart has a text summary, and a table view for screen readers.

### 4. Demo panel (`/admin/demo`)
- **Buat Data Demo:** choose a period (normal, KRS, UTS, UAS), then generate. Owner only.
- **Reset:** replace demo data with a fresh set, after confirmation. Owner only.
- **Mulai Kelas Sekarang:** creates a class that is live now, any hour or day, linked to the demo lecturer and student. Available to demo accounts, one live class at a time.
- Shows when data was last generated and for which period.
- A nightly job at 02:00 WIB regenerates with the last chosen period, so dates stay current and visitors' changes are cleared.

### 5. Pages
- **Student:** Hari Ini, Jadwal, Kelas (materials, assignments, attendance, grades), KRS, Nilai (KHS, transcript, graduation progress), Ujian, Skripsi (when eligible), Status Kuliah, Pembayaran, Kalender Akademik, Acara, Notifikasi, Profil
- **Parent:** Ringkasan, Jadwal, Kehadiran, Nilai, Status Kuliah, Pembayaran, Kalender Akademik, Notifikasi, Profil
- **Lecturer:** Hari Ini, Kalender Akademik, Jadwal, Kelas (sessions, materials, assignments, attendance, grades, analytics), Mahasiswa Wali, Skripsi, Permohonan Izin, Acara, Notifikasi, Profil
- **Admin:** Ringkasan, Semester, Fakultas dan Prodi, Mata Kuliah, Kelas, Pengguna, KRS, Ujian, Skripsi, Kelulusan, Status Kuliah, Pembayaran, Kalender Akademik, Orang Tua, Acara, Pengumuman, Demo

### 6. Design

#### 6.1 Direction
Calm, academic, and quick to read. It should feel like a well-made timetable, not an admin template.
The first question on every home page is "what do I need to do now?", so time and next action come before statistics.

#### 6.2 Signature element: the session strip
A row of 16 small cells, one per session, showing a whole class at a glance.
- Past sessions are filled by attendance status, today's is outlined in amber, and future ones are empty. UTS and UAS cells are taller.
- Use it on class cards, the class page, the attendance page, the parent view, and as the attendance chart in class analytics.
- The large version shows a letter in each cell: H (hadir), T (terlambat), I (izin), A (alpa), with translated letters and a legend per language. The small version has one text summary, such as "9 dari 10 hadir".
- Build it once as `SessionStrip` and spend extra care on it. Keep everything around it quiet.

#### 6.3 Colors
| Token | Light | Dark | Use |
|---|---|---|---|
| Background | `#FAFAF9` | `#0C0F0D` | Page |
| Surface | `#FFFFFF` | `#151A17` | Cards, tables, dialogs |
| Border | `#E7E5E4` | `#29312C` | Lines |
| Text | `#1C1917` | `#F5F5F4` | Main text |
| Muted text | `#57534E` | `#A8A29E` | Secondary text |
| Primary | `#14532D`, white text | `#4ADE80`, dark text | Main button, active navigation |
| Accent | `#F59E0B`, dark text | `#FBBF24`, dark text | Live now, due today. Nothing else |
| Present | `#15803D` | `#4ADE80` | Status |
| Late | `#C2410C` | `#FB923C` | Status |
| Excused | `#1D4ED8` | `#93C5FD` | Status |
| Absent, error | `#B91C1C` | `#FCA5A5` | Status |

Status always has a text label or letter, never color alone. Check WCAG AA contrast in both modes.

#### 6.4 Type, spacing, shape
- **Font:** Plus Jakarta Sans, with Noto Sans SC for Chinese. Use tabular numbers for times, scores, SKS, and money.
- **Sizes:** 12, 14, 16, 20, 28 px. Body is 16 on mobile and 14-16 on desktop. Only one 28 px heading per page.
- **Weights:** 400, 500, 700. Sentence case everywhere, no all-caps labels.
- **Spacing:** multiples of 4. Content is at most 1200 px wide, reading text at most 70 characters.
- **Shape:** 8 px radius. Borders separate things; shadows only on menus and dialogs.

#### 6.5 Navigation
| Screen | Width | Layout |
|---|---|---|
| Phone | Below 768 px | Bottom bar, one column |
| Tablet | 768-1023 px | Narrow icon sidebar with short labels that opens to full, up to two columns |
| Desktop | 1024 px and up | Full sidebar, full layout |

- **Desktop:** sidebar in groups. Students: Kuliah, Akademik, Keuangan, Kampus. Other roles group the same way, and empty groups are hidden.
- **Mobile:** bottom bar with 5 items. The rest is under Lainnya.

| Role | Bottom bar |
|---|---|
| Student | Hari Ini, Jadwal, **Scan** (center), Kelas, Lainnya |
| Lecturer | Hari Ini, Jadwal, Kelas, Bimbingan, Lainnya |
| Parent | Ringkasan, Kehadiran, Nilai, Pembayaran, Lainnya |
| Admin | Ringkasan, Kelas, Pengguna, Demo, Lainnya |

- A small "Mode Demo" label is always visible in the header, with a quick switch between demo roles.
- Tablets in landscape often get the desktop layout, so it must work fully by touch: nothing depends on hover, and touch targets are at least 44 px.
- Rotating the device must not lose form input or the current page.
- **Jadwal on tablet:** full week grid.
- **KRS on tablet:** two columns in landscape, phone layout in portrait.
- **QR on tablet:** the code fills the shorter side of the screen in both orientations.
- **Tables on tablet:** stay tables, hiding less important columns first.

#### 6.6 Key screens
- **Login:** one short sentence about the project, the demo role buttons first, then the normal login form.
- **Hari Ini (student):** a vertical timeline of today with a "now" line. The next class is the largest item, with its room or Join button. Below it: tasks due, then announcements. No row of statistic cards.
- **Jadwal:** week grid on desktop, one day with a swipeable date row on mobile.
- **Kelas:** session strip on top, then tabs.
- **QR (lecturer):** full screen, white behind the code in both modes, a ring counting down 10 seconds, and names appearing as students check in.
- **Scan (student):** opens the camera immediately, then shows a clear full-screen result: Hadir, Terlambat, or the exact reason it failed.
- **KRS:** class list on the left, chosen classes with a live SKS total and a mini week grid on the right. On mobile the total stays at the bottom. Clashes show in the grid.
- **Transcript, KHS, receipts:** look like paper documents on screen and match the PDF.

#### 6.7 Behaviour
- **Motion:** 150-200 ms, only to show a change. The check-in result is the one moment that may be more expressive. Respect reduced motion.
- **Tables:** become stacked rows on mobile, never a page that scrolls sideways.
- **Empty states:** say what will appear and offer the next action.
- **Errors:** say what happened and how to fix it, next to the field.
- **Buttons:** name the action ("Kumpulkan Tugas", not "Submit" or "OK"), and use the same words in the confirmation.
- **Touch targets:** at least 44 px, with visible keyboard focus.
- **Icons:** Lucide only, always with a label in navigation. No emoji as icons.
- **Avoid:** gradients, glass effects, a card around everything, rows of identical statistic cards, and decorative illustrations.

#### 6.8 Components
Use shadcn/ui: Sidebar, Card, Table, Tabs, Dialog, Sheet, Form, Calendar, Badge, Command, Sonner, Skeleton, Chart.
Build ourselves: `SessionStrip`, `DayTimeline`, `WeekGrid`, `StatusBadge`, `QrDisplay`, `QrScanner`, `ProgressSteps` (skripsi, graduation).

### 7. Not building
Real payments, remedial exams, live chat, forums, plagiarism checks, online quizzes, native apps, multiple universities, and Zoom or Meet API integration.

---

## Part 2: Database

Supabase Postgres. This is the design; the migrations are the final source of truth. Update this part when they change.

### 1. Conventions
- `id uuid` primary key and `created_at timestamptz` on every table.
- `is_demo boolean not null default false` on every table.
- Use foreign keys, unique constraints, and checks. Index foreign keys and columns used in RLS.
- Statuses are Postgres enums or checked text.
- `name` in `faculties`, `study_programs`, and `courses`, and `title` in `calendar_items`, are `jsonb` with `id`, `en`, and `zh`. `id` is required and is the fallback.

### 2. Tables

#### People
| Table | Main columns |
|---|---|
| `profiles` | `auth_user_id` (unique, nullable), `role`, `full_name`, `email`, `avatar_url`, `is_owner`, `is_demo_account`. Only the server script sets the last two |
| `students` | `profile_id` (unique), `nim` (unique), `study_program_id`, `advisor_id`, `entry_year`, `status` |
| `parent_links` | `parent_profile_id`, `student_id` (unique together), `relationship` |
| `lecturers` | `profile_id` (unique), `nidn` (unique), `faculty_id` |

`auth_user_id` is nullable so generated people can exist without a login. Only the demo accounts and the owner have one.

#### Academic structure
| Table | Main columns |
|---|---|
| `faculties` | `code`, `name` |
| `study_programs` | `faculty_id`, `code`, `name`, `degree`, `registration_fee`, `fee_per_sks` |
| `semesters` | `academic_year`, `term` (ganjil, genap), `starts_on`, `ends_on`, `krs_opens_at`, `krs_closes_at`, `is_active` (only one true) |
| `calendar_items` | `semester_id`, `title`, `kind`, `starts_on`, `ends_on` |
| `courses` | `study_program_id`, `code`, `name`, `sks`, `recommended_semester`, `is_required`, `kind` (regular, thesis) |
| `course_prerequisites` | `course_id`, `required_course_id` |
| `classes` | `course_id`, `semester_id`, `lecturer_id`, `section`, `capacity`, `weight_assignment`, `weight_uts`, `weight_uas`, `grades_published_at`. A thesis class has no meetings or sessions, and its lecturer is the coordinator |
| `class_meetings` | `class_id`, `weekday`, `start_time`, `end_time`, `room` (weekly pattern, used for clash checks) |
| `class_sessions` | `class_id`, `number` (1-16, unique per class), `type` (lecture, uts, uas), `topic`, `starts_at`, `ends_at`, `mode`, `room`, `meeting_url`, `status` |

#### KRS and enrollment
| Table | Main columns |
|---|---|
| `krs` | `student_id`, `semester_id` (unique together), `status`, `submitted_at`, `reviewed_by`, `note` |
| `krs_items` | `krs_id`, `class_id` (unique together) |
| `enrollments` | `student_id`, `class_id` (unique together) |

#### Learning
| Table | Main columns |
|---|---|
| `materials` | `session_id`, `title`, `file_path`, `url`, `is_published` |
| `material_views` | `material_id`, `student_id` (unique together), `first_opened_at` |
| `assignments` | `class_id`, `session_id`, `title`, `instructions`, `due_at`, `allow_late`, `attachment_path`, `scores_published_at` |
| `submissions` | `assignment_id`, `student_id` (unique together), `file_path`, `submitted_at` |
| `submission_reviews` | `submission_id` (unique), `score`, `feedback`, `reviewed_by` |

Reviews are a separate table so RLS can hide them until the scores are published.

#### Attendance
| Table | Main columns |
|---|---|
| `attendance_windows` | `session_id` (unique), `opened_at`, `late_after`, `closed_at` |
| `attendance` | `session_id`, `student_id` (unique together), `status`, `checked_in_at`, `method` (qr, manual, leave) |
| `leave_requests` | `session_id`, `student_id`, `reason`, `file_path`, `status`, `reviewed_by`, `note` |

#### Grades and exams
| Table | Main columns |
|---|---|
| `grades` | `enrollment_id` (unique), `assignment_score`, `uts_score`, `uas_score`, `final_score`, `letter`, `points` |
| `exam_seats` | `session_id`, `student_id` (unique together), `seat_number` (unique per session) |

IPS, IPK, attendance percentage, SKS passed, and retake status are calculated, not stored.
A retake is a new enrollment in another class of the same course, so old attempts are never overwritten. For thesis classes only `final_score`, `letter`, and `points` are used.

#### Skripsi
| Table | Main columns |
|---|---|
| `theses` | `student_id` (one active per student), `title`, `abstract`, `preferred_supervisor_id`, `status`, `seminar_passed_at`, `final_file_path`, `note` |
| `thesis_enrollments` | `thesis_id`, `enrollment_id` (unique). One row per semester of work |
| `thesis_supervisors` | `thesis_id`, `lecturer_id` (unique together), `defense_approved_at` |
| `thesis_guidance_logs` | `thesis_id`, `supervisor_id`, `met_on`, `notes`, `file_path`, `status`, `feedback` |
| `thesis_defenses` | `thesis_id`, `attempt` (unique together), `starts_at`, `ends_at`, `room`, `meeting_url`, `result`, `revision_notes` |
| `thesis_scores` | `defense_id`, `lecturer_id` (unique together), `role` (supervisor, examiner), `score` |

#### Status and payments
| Table | Main columns |
|---|---|
| `student_semesters` | `student_id`, `semester_id` (unique together), `status`, `reason` |
| `bills` | `student_id`, `semester_id`, `kind` (registration, sks), `due_at`, `paid_at` (unique per student, semester, and kind) |
| `bill_items` | `bill_id`, `description`, `amount` (whole rupiah, negative for discounts) |
| `virtual_accounts` | `bill_id`, `bank_code`, `number` (unique, starts with `0000`), `expires_at`, `replaced_at` |
| `payments` | `bill_id` (unique), `virtual_account_id`, `amount`, `paid_by`, `paid_at`, `receipt_number` (unique) |

SKS and IPS are calculated when Status Kuliah is shown. Overdue is calculated from `due_at`.

#### Campus and system
| Table | Main columns |
|---|---|
| `events` | `title`, `description`, `kind`, `speaker`, `location`, `starts_at`, `ends_at`, `quota`, `registration_closes_at`, `poster_path` |
| `event_registrations` | `event_id`, `profile_id` (unique together), `checked_in_at`, `certificate_code` (unique, random) |
| `announcements` | `author_id`, `scope` (class, program, all), `class_id`, `study_program_id`, `title`, `body` |
| `notifications` | `profile_id`, `message_key`, `params` (jsonb), `href`, `read_at`. Translated when shown |
| `audit_logs` | `actor_id`, `action`, `entity`, `entity_id`, `before`, `after`, `reason` |
| `demo_state` | one row: `period`, `generated_at`. Not a demo row, so Reset keeps it |

Phase 10 adds `evaluation_receipts` (who has answered) and `evaluation_responses` (answers with no student ID or exact time). Never link the two.

### 3. Row Level Security

Helper functions: `current_profile_id()`, `current_role_name()`, `is_enrolled(class_id)`, `teaches(class_id)`, `advises(student_id)`, `is_parent_of(student_id)`.
Make them `security definer` with a fixed `search_path` so policies do not call each other in a loop.

| Data | Student reads | Lecturer reads | Who writes |
|---|---|---|---|
| Structure, semesters, courses, classes | All | All | Admin |
| Session details with `meeting_url` | Enrolled | Own classes | Lecturer of the class, admin |
| Materials | Enrolled and published | Own classes | Lecturer of the class |
| Material views | None | Totals only, through `class_analytics` | Server functions only |
| Submissions | Own | Own classes | Student through server function |
| Submission reviews | Own, after publishing | Own classes | Lecturer of the class |
| Attendance | Own | Own classes | Server functions only |
| Leave requests | Own | Own classes | Student creates, lecturer decides, through server functions |
| KRS | Own | Advisees | Server functions only |
| Grades | Own, after publishing | Own classes | Lecturer until published |
| Skripsi | Own; scores after publishing | Supervised, examined, or coordinated | Server functions only |
| Notifications | Own | Own | System creates, owner of the row marks read |
| Audit logs | None | None | Server functions only, admin reads |

- Status Kuliah: student, their parents, and their advisor read. Bills and payments: student and their parents read. Admin reads all. Writes go through server functions.
- Parents read schedule, attendance, published grades, and skripsi step through views that leave out the hidden fields in Part 1 (3.21). RLS filters rows, not columns, so never give parents direct access to those tables.
- Nobody can change their own `role` or `is_owner`.
- Students can see classmates' names, but not their email, NIM, grades, or attendance.

### 4. Critical server functions
Write these as Postgres functions so each one is a single transaction.

- `submit_krs(krs_id)`: lock the class rows in ID order, recheck every KRS rule, count reserved seats, then submit.
- `review_krs(krs_id, decision, note)`: advisor only. Approval creates enrollments.
- `record_check_in(session_id, student_id)`: called only from the server after the QR signature is verified. Checks enrollment and the open window. Repeating it is harmless.
- `close_attendance(session_id)`: marks students without a status as absent.
- `review_leave(request_id, decision, note)`: approval sets attendance to excused.
- `publish_grades(class_id)` and `reopen_grades(class_id, reason)`.
- `review_thesis(...)`, `schedule_defense(...)`, `record_defense_score(...)`, and `publish_thesis_grade(thesis_id)`: check the caller's duty, the step order, and time clashes. Publishing writes to `grades` for the latest enrollment.
- `confirm_graduation(student_id)`: rechecks every requirement.
- `class_analytics(class_id)`: lecturer of the class or admin only. Returns totals and the attention list, calculated when asked and not stored.
- `create_virtual_account(bill_id, bank_code)`: the student or a linked parent only.
- `simulate_payment(virtual_account_id)`: called only from the server when `DEMO_MODE=true`. Locks the bill, checks the number is still valid, and is harmless when repeated.
- `close_krs_period(semester_id)`: sets Non-Aktif where there is no approved KRS.
- `register_event(event_id)`: locks the event row and checks the quota.

Each function checks the caller itself. Functions meant only for the server must have `execute` revoked from `public`, `anon`, and `authenticated`.

### 5. Demo data

#### Generator
`buildDemoData({ now, period, seed })` in `src/lib/demo/` is a pure function that returns rows. The same input always gives the same output, so it can be tested.

`replace_demo_data(payload, period)` then deletes old demo rows and inserts new ones **in one transaction**, so visitors never see a half-empty app and a failure keeps the old data.

#### Size
2 faculties, 4 programs, 12 lecturers, 80 students, about 24 active classes, 6 events. Always include one student close to the absence limit, one nearly full class, and one assignment due today.

#### Dates by period
Week 1 starts on a Monday, in `Asia/Jakarta`.

| Period | Where today falls |
|---|---|
| Normal | Week 6 |
| KRS | One week before week 1, KRS open |
| UTS | Week 8 |
| UAS | Week 16 |

- Sessions before `now` have attendance and materials. Sessions after `now` have a schedule only.
- Normal, UTS, and UAS: the demo student and demo lecturer always have something today. On a weekend, add a make-up class (*kelas pengganti*).
- KRS: no classes yet. The demo student has a draft KRS, and the demo lecturer has KRS waiting for review.
- Term follows the start date: July-December is ganjil, otherwise genap. Earlier semesters alternate backwards.
- The demo student is in semester 5 during ganjil and semester 4 during genap, with every earlier semester completed and graded. They failed one course and are retaking it now, and hold one C that can be improved.
- The final-year demo student is in semester 7 during ganjil and semester 8 during genap, with at least 120 SKS passed and a skripsi in the bimbingan stage. The demo lecturer supervises them, and a meeting is logged for today awaiting confirmation. In the UAS period they have a sidang today instead.
- The demo parent is linked to the demo student and one younger student in the same university. The demo student has paid every earlier bill and has one unpaid bill due within a week, so payment can be tried. In the KRS period that bill is the registration fee.
- Other generated students include one on Cuti, one Non-Aktif, and one with an overdue bill.
- Scores and attendance follow believable patterns, not pure random numbers: one clearly hard assignment, attendance that dips mid-semester, and 3-4 students needing attention in each of the demo lecturer's classes.
- The academic calendar covers the whole academic year around today.
- Other generated students cover every skripsi step, including one who must repeat the sidang and one ready to graduate.

#### Marking and reset
- The demo login accounts and their `profiles` rows are permanent. They are created by `pnpm db:accounts`, have `is_demo = false`, and are not deleted by Reset.
- Their `students` and `lecturers` rows are demo rows and are regenerated.
- A trigger sets `is_demo = true` on anything a public demo account creates, so Reset also removes visitors' changes.
- Real rows must not reference demo rows, except the owner's own test data, which the generator must handle by failing with a clear message.
- Delete uploaded demo files from Storage after the transaction succeeds. Seed files live in a separate folder and stay.

#### Nightly job
A Vercel cron job calls a route protected by `CRON_SECRET` and regenerates using the period in `demo_state`. Cron uses UTC: 02:00 WIB is 19:00 UTC the day before.

### 6. Storage
Private buckets: `materials`, `submissions`, `leave-letters`, `theses`. Public bucket: `event-posters`.
Check file type and size on the server, and use generated file names instead of the user's. Limit uploads per demo account.

### 7. Environment variables
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY        # server only
ATTENDANCE_QR_SECRET       # server only
CRON_SECRET                # server only
DEMO_ACCOUNT_PASSWORD      # server only
OWNER_PASSWORD             # server only, read by db:accounts
DEMO_MODE
```

---

## Part 3: Roadmap

Work on one phase at a time. A phase is finished only when every box is ticked, `pnpm check` passes, and its pages work on phone, tablet (portrait and landscape), and desktop in all three languages.
**Version 1 is phases 1-5.** Deploy at the end of every phase, starting with phase 1.

### Phase 1: Foundation
- [ ] Next.js, TypeScript, Tailwind, shadcn/ui, Supabase, Vitest, Playwright, and all scripts listed under Commands
- [x] Theme colors, font, dark mode
- [x] Three languages with next-intl, language switcher, and a test that fails if the message files have different keys
- [ ] `profiles`, all four roles (parent pages come in phase 8), RLS helper functions
- [ ] Login, logout, one-click demo login, `pnpm db:accounts`
- [ ] Layout for each role: full sidebar on desktop, icon sidebar on tablet, bottom bar on phone
- [x] Playwright runs at phone, tablet, and desktop sizes
- [ ] `/dev/ui` page (development only) showing `SessionStrip`, `StatusBadge`, colors, and type in light, dark, and all three languages. The owner approves the look here before real pages are built
- [ ] **Done when:** each role reaches only its own pages, proven by an e2e test

### Phase 2: Academic data, schedule, demo panel
- [ ] Faculties, programs, courses, semesters, classes, sessions, and enrollments
- [ ] Admin pages to manage them
- [ ] Schedule in day and week views
- [ ] Academic calendar page with PDF download
- [ ] Reschedule and cancel a session
- [ ] Demo generator, period choice, Reset, "Mulai Kelas Sekarang", nightly job
- [ ] "Hari Ini" home page for each role
- [ ] **Done when:** the generator passes tests on a weekday, a weekend, and across a new year, and public demo accounts cannot call Reset

From here on, every phase also extends the demo generator with its new data.

### Phase 3: KRS
- [ ] `grades` table with generated past grades, because SKS limits and prerequisites need them
- [ ] Failed courses, retakes, and improvement rules
- [ ] SKS limit, prerequisite, clash, and capacity rules with unit tests
- [ ] Student KRS page with clear reasons when a class is blocked
- [ ] Advisor approval and rejection with a note
- [ ] **Done when:** a test with two students submitting for the last seat lets only one succeed

### Phase 4: Materials, online classes, assignments
- [ ] Materials by session with private files
- [ ] Meeting link with timed Join button
- [ ] Assignments, submissions, late label, scores, feedback
- [ ] Announcements and in-app notifications
- [ ] **Done when:** a student outside the class cannot read its materials or meeting link, proven by a test

### Phase 5: QR attendance and leave
- [ ] Rotating signed QR code and scanner
- [ ] Live attendance list, manual correction, closing
- [ ] "Simulasikan Scan" in demo mode
- [ ] Absences left and UAS eligibility
- [ ] Leave requests
- [ ] **Done when:** expired, edited, and wrong-class codes are rejected by tests, and scanning works on a real phone over HTTPS
- [ ] **Version 1:** README with screenshots, demo link, architecture, and how the QR system prevents cheating

### Phase 6: Grades, exams, class analytics
- [ ] Weights, grade entry, publish, reopen with a reason
- [ ] KHS and transcript with PDF export
- [ ] Exam schedule and seats
- [ ] Class analytics, with unit tests for each "Perlu Perhatian" rule
- [ ] Attempt history, blocked courses, low IPS warning
- [ ] **Done when:** IPS and IPK tests cover retakes, failed courses, and semesters with no grades

### Phase 7: Skripsi and graduation
- [ ] Requirements check, title, supervisors, guidance log
- [ ] Seminar, sidang scheduling, scores, revisions, final file, grade
- [ ] Continuing the same thesis in a new semester
- [ ] Graduation progress and admin confirmation
- [ ] **Done when:** tests cover a skipped step, a repeated sidang, an examiner with a time clash, and a thesis that takes two semesters

### Phase 8: Status Kuliah, payments, parents
- [ ] Status Kuliah page, status rules, PDF
- [ ] Bills, dummy virtual accounts, simulated payment, PDF receipt
- [ ] Registration fee check in KRS
- [ ] Parent links, child picker, parent pages and notifications
- [ ] **Done when:** tests prove a parent cannot read another student or any hidden field, and pressing pay twice creates one payment

### Phase 9: Events and PWA
- [ ] Events, quota, registration, QR check-in
- [ ] PDF certificate and public verification page
- [ ] Installable PWA, then web push
- [ ] **Done when:** it installs on Android and iPhone, and never caches private pages for the next user
- [ ] Push subscriptions store their language, so push messages are translated too

### Phase 10: Extras
- [ ] Global search
- [ ] Course evaluation (EDOM)
- [ ] Calendar export
- [ ] Change history page

### First prompt for Claude Code
> Read all of CLAUDE.md. Tell me about anything unclear or contradictory first. Then plan Phase 1 only and wait for my approval before writing code.
