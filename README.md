# Semesta

A university LMS and academic information system for the web, in Indonesian, English, and Simplified Chinese. It works on phones, tablets, and desktops.

This is a portfolio demo. No real university uses it, and every name, grade, and class in it is made up.

![The lecturer's attendance screen: a large QR code with a countdown ring, and the students who have checked in](docs/screenshots/attendance-lecturer.png)

## What it does

- **QR attendance:** the lecturer shows a code that changes every 10 seconds, students scan it, and names appear on the lecturer's screen within seconds.
- **Course registration (KRS):** checks the credit limit, prerequisites, schedule clashes, and seats, and says exactly why a class cannot be taken. Two students can never get the same last seat. An approved KRS can be downloaded as a PDF.
- **Waitlist:** a full class has a queue. A free seat goes at once to the first student who has submitted a KRS and still meets every rule, and is added to that KRS.
- **Degree planner:** students plan their courses until graduation, with warnings about prerequisites, terms, and credits. Expected grades show the averages they would give, and never become real grades.
- **Short semester (semester antara):** the same 16 sessions in eight weeks, only for repeating a course and with at most 9 credits. It has no registration fee and never changes the next credit limit.
- **Classes:** materials, assignments, scores, announcements, and online meeting links, visible only to the people in the class.
- **Group projects:** students form groups or the lecturer arranges them, with one button for everyone who is left over. Each group has a to-do list that shows who does what. One member hands in for everyone, and the lecturer gives one score with exceptions where needed. Two students can never both take the last place in a group.
- **Course plans (RPS):** learning outcomes, references, and a plan for every session, which students can read before they choose a class. A plan can be copied from another section and downloaded as a PDF.
- **Class journal (Berita Acara):** after each lecture the lecturer notes what was taught, next to the planned topic and the attendance. Admins see which sessions have none. Students do not see it.
- **Rubrics:** the lecturer gives points per criterion, students see the criteria before they hand in, and the database adds the points up to the score. A rubric is locked once the first score is given.
- **Discussions:** every class has questions and answers, and the person who asked or the lecturer marks the best one. Every project group has its own thread, which the lecturer can read. New posts appear within a few seconds.
- **Personal messages:** students write to classmates, their lecturers, their advisor, and their thesis supervisors, and lecturers write back. Parents and admins have no messages and cannot read any. A notification says who wrote, never what.
- **Final grades and transcripts:** the lecturer sets the weights, enters scores, and publishes. Publishing locks the grades. Students get a semester report (KHS) and a transcript on screen and as a PDF, with every attempt at a repeated course.
- **Class analytics:** which students need help and why, attendance by session, and which assignment was hard. The rules are plain and always show their reason.
- **Thesis:** from the title to the grade, with a timeline that says what is needed next. Students log their meetings, supervisors confirm them, and admins plan a defense only when the whole panel, the student, and the room are free. An unfinished thesis continues in the next semester.
- **Graduation (yudisium):** every requirement with what is still missing, from credits and activity points to unpaid bills and library books. Students register during an open period, and an admin decides after the database has checked everything again. The result has honors by fixed rules.
- **Activity points:** checking in to an event adds points by itself. For anything else the student uploads proof, and the academic advisor decides.
- **First year (Mahasiswa Baru):** a checklist that ticks itself from real data, such as the paid fee and the approved KRS, never by hand. The orientation (PKKMB) has days, groups with an older student as mentor, and QR check-in. Coming every day gives a PDF certificate at once, and a corrected day takes it back.
- **Graduation ceremony (wisuda):** gown size, guests, and a seat number at once. Two graduates can never get the same last seat, and check-in uses the rotating QR code. The graduation letter and the diploma supplement (SKPI) are PDFs with a code that anyone can check at `/verify`.
- **Graduate survey:** four anonymous questions. Admins see totals only, from five answers.
- **Exams:** date, room, and seat number, and a clear reason when a student has missed too many classes to sit the final exam. The exam card is a PDF that says the same.
- **Enrollment status:** one row for every semester with credits and averages, a small chart, and a PDF.
- **Payments, simulated:** bills for registration and credits, a dummy virtual account number with a 24-hour countdown, and a receipt as a PDF. No money moves. Pressing pay twice, or from two devices at once, creates one payment. Registration must be paid before a KRS can be submitted.
- **Help with payments:** scholarships with a quota, a minimum GPA, and a deadline, relief for a single bill, and paying in 2 or 3 parts. The last scholarship place goes to exactly one student, a bill never gets two discounts, and no part can be paid twice. The first part of the registration fee is enough to submit a KRS.
- **Parents:** follow the schedule, attendance, published grades, and bills of their children, and can pay a bill. Submitted files, feedback, leave reasons, and meeting links never reach them.
- **Leave requests:** a student uploads a letter, and the lecturer approves or rejects it with a note.
- **Letters and leave of absence:** students ask for an enrollment letter, or a letter that introduces them to a place for an internship or research. Each one is a PDF with a code that anyone can check at `/verify`. A leave of absence goes to the advisor first, then to an admin.
- **Grade appeals:** within seven days, once per class. The lecturer keeps the grade or proposes a correction, and it changes only after an admin confirms it. No other grade changes.
- **Student card:** on the profile page, with a QR code that opens a page confirming the card. The code changes every minute and stops working after about five, so a screenshot is worth nothing.
- **Consultations:** lecturers open time slots, and their advisees book one with a topic. Two students can never get the same slot, and none of them clash with a class or a thesis defense.
- **Internship and community service:** taken like a course, but without weekly sessions. The student proposes a place, the coordinator approves it and assigns a supervisor, and the logbook, the report, and the grade follow in that order. The field supervisor counts for 40% and the lecturer for 60%.
- **Assistants:** students apply to help one class (asisten dosen) or to work for a campus unit such as the library (asisten mahasiswa). The rules are checked again when someone is chosen, the last place goes to exactly one student, and nobody has two positions. A class assistant can open the QR attendance, answer questions with a label, and prepare materials and scores as drafts that only the lecturer publishes. They never see final grades. Hours are logged and confirmed, and a finished semester gives a PDF certificate and activity points.
- **A semester elsewhere (MBKM):** one semester of exchange, work, teaching, or research that replaces up to 20 credits of courses. The advisor and then an admin decide, a supervisor grades every course, and the results appear in the transcript like any other.
- **Profile pictures:** drawn in the browser from each made-up name, so there are no photos and no uploads.
- **Schedule and academic calendar:** day and week views with assignment deadlines, moved and cancelled sessions with the reason, a PDF of the calendar, and the semester's sessions as a file for any calendar app.
- **Search:** Ctrl K (or Command K) finds classes, people, and pages. Everyone finds only what they may open.
- **Course evaluation:** five anonymous questions that a student answers before the semester report opens. Lecturers see averages only, after grades are published and with at least five answers.
- **Change history:** every corrected attendance and every grade that was reopened or changed, with who did it and why.
- **Events:** seminars, workshops, and student club activities with a poster and a limited number of places. Two people can never get the same last place. Check-in uses the same rotating QR code as a class, and everyone who came gets a certificate with a code that anyone can check at `/verify`.
- **Installable app:** works from the home screen, with push messages in the language of each device. They stop when someone logs out.
- **Demo data:** generated relative to today, so there is always a class to try. It is rebuilt every night.

| Today, for a student | Scan result | Attendance of a class |
| --- | --- | --- |
| ![Student home page with today's classes](docs/screenshots/student-today.png) | ![Full-screen confirmation after a scan](docs/screenshots/scan-result.png) | ![Session strip and absences left](docs/screenshots/attendance-student.png) |

![Class analytics: students who need attention with the exact reason, and attendance by session](docs/screenshots/class-analytics.png)

![Events with their posters, places left, and registration status](docs/screenshots/events.png)

![Course evaluation: average answers of students for each class of the lecturer](docs/screenshots/evaluations.png)

![Group project: students without a group, and the groups with their members, work, and score](docs/screenshots/group-project.png)

![Grading with a rubric: points per criterion, and their sum](docs/screenshots/rubric.png)

![Class discussion: a question with its answers, and the best one on top](docs/screenshots/discussion.png)

![Consultations: time slots of an advisor, with the students who booked them and their topics](docs/screenshots/consultations.png)

![Thesis: the next step, the logged meetings, and the timeline to the grade](docs/screenshots/thesis.png)

## Try QR attendance with one device

1. On the login page, choose **Coba sebagai Dosen**, then press **Mulai Kelas Sekarang**. This starts a class that is running now.
2. Press **Mulai Presensi** on that class. The QR code appears.
3. Switch to **Mahasiswa** from the **Mode Demo** menu, open **Scan**, and press **Simulasikan Scan**.

With a second device, sign in as Mahasiswa there and scan the code with its camera. The camera needs an `https` address or `localhost`, so locally use `pnpm dev:phone`. The simulated scan skips only the camera: the server runs the same check for both.

## How the QR code prevents cheating

A fixed QR code could be photographed once and used all semester. Here each code contains three things:

```
SEMESTA1.<session>.<10-second window>.<signature>
```

Events and graduation ceremonies use the same code with their own prefixes, so a code for an event never works for a class.

The signature is an HMAC-SHA256 of the session and the window, made with a secret that never leaves the server. When a student scans, the server checks, in this order:

1. The person is signed in, as a student for a class, as a student or lecturer for an event, or as a graduate with a seat for a ceremony.
2. The signature is right. A code that was edited, or made by someone else, fails here.
3. The window is the current one or the one before it. Older codes fail.
4. The student is enrolled in that class.
5. The lecturer has opened attendance and has not closed it.

The database records the check-in in one transaction, with one row per student and session, so scanning twice changes nothing. Students cannot write attendance themselves: the function that records it can only be called by the server. Only the lecturer of the class can fetch codes, and every correction by hand is logged with who made it.

**What it does not prevent.** A photo sent to a friend within about 10 to 20 seconds can still work, and so can lending someone your account. The live list with names helps the lecturer notice both. A location check for onsite classes would make it harder, and is not built.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    L[Lecturer screen]
    S[Student scanner]
  end
  subgraph Server[Next.js server]
    C[Code endpoint]
    A[Check-in action]
  end
  D[(Supabase Postgres)]
  L -- asks every 2 seconds --> C
  C -- signed code and names --> L
  S -- scanned text --> A
  A -- verified session --> D
  C -- reads the list --> D
```

- **Next.js App Router and TypeScript.** Pages are Server Components. Changes go through Server Actions that validate the input and check the role.
- **Supabase Postgres.** Row Level Security is on for every table, so hiding a button is never the only protection. Steps that must not half-finish, such as submitting a KRS or closing attendance, are Postgres functions in one transaction.
- **Academic rules** (credit limits, grades, absences, clashes) are pure functions in `src/lib/academic`, with unit tests. The current time is always passed in.
- **Polling instead of a live socket.** Session cookies are hidden from page scripts, so the browser never holds a database login. The lecturer's screen asks the server every 2 seconds while it is visible.
- **Nothing private stays on the device.** The service worker stores one page, "No connection", which is the same for everyone. Schedules, grades, and bills always come from the server, so the next person on a shared computer finds nothing.
- **Push messages.** The database hands out each notification once, and the server sends it after the page has answered. It sends only to the push services of the known browsers. Every login and logout removes the browser's subscription.
- **Anonymous means anonymous.** Who has evaluated a class and what was answered are two tables with nothing in common except the class. The answers have no student and no time, and no signed-in account can read either table, not even an admin.
- **Text from visitors.** Posts and messages are plain text, and links in them are not clickable. No account reads or writes their tables directly: every read and write goes through a database function that checks who is asking. A shared demo account can post 10 times per minute and 100 times per day, and the owner can stop all posting with one button.
- **Private files.** Uploads go straight to storage through signed addresses. The server checks each file's size and first bytes before anything can use it, and links last 60 seconds.
- **Demo generator.** `buildDemoData({ now, period, seed })` is a pure function. The result replaces the old data in one transaction.

```
src/app/            pages, one folder per role
src/features/       actions, queries, and components per feature
src/lib/academic/   academic rules
src/lib/attendance/ signed QR codes
src/lib/demo/       demo data generator
supabase/migrations database schema, policies, and functions
messages/           texts in three languages
tests/              database and browser tests
```

## Run it locally

You need Node.js 22.12 or newer, pnpm, and a Supabase cloud project for development.

1. `pnpm install`
2. Copy `.env.example` to `.env.local` and fill it in.
3. `pnpm exec supabase login`, then `pnpm exec supabase link`. With more than one Supabase account, put an access token in `.env.local` instead of relying on the login.
   Push messages are optional: `pnpm exec web-push generate-vapid-keys` makes the keys for them.
4. `pnpm db:push` creates the tables, and `pnpm db:accounts` creates the demo accounts.
5. `pnpm dev`, then sign in as the owner and choose **Buat Data Demo** on the Demo page.

| Command | What it does |
| --- | --- |
| `pnpm dev:phone` | The same as `pnpm dev`, on `https`, for a phone or tablet on the same Wi-Fi. It makes its own certificate, so the browser shows a warning the first time |
| `pnpm check` | Types, lint, and unit tests |
| `pnpm test:db` | Access rules and database functions, on the development project |
| `pnpm test:e2e` | Browser tests on phone, tablet, and desktop sizes |

The browser tests hold a real QR code in front of a simulated camera, and prove that expired, edited, and wrong-class codes are refused. They also prove that nothing private is stored in the browser after logging out.
