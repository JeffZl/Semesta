import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";

import type { Localized } from "./curriculum";
import type { Period } from "./periods";
import type { Random } from "./random";

type Input = {
  random: Random;
  now: Date;
  period: Period;
  /** The class where the demo lecturer and the demo student meet. Its other students, by profile. */
  mainClass: { id: string; name: Localized; section: string };
  classmates: readonly string[];
  /** The group project that is in progress: the groups, and the profiles of their members. */
  groups: readonly { id: string; assignmentId: string; number: number; title: string; members: readonly string[] }[];
  accounts: { student: string; finalStudent: string; lecturer: string };
  nameOf: (profileId: string) => string;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/**
 * Questions in the main class, the threads of the running group project, and a few personal messages.
 * Something always waits for each demo account: a question without an answer, one without a best answer, and an
 * unread message. In the KRS period nobody shares a class yet, so only the messages with the lecturer exist.
 */
export function buildDiscussions(input: Input) {
  const { random, now, mainClass, classmates, accounts, nameOf } = input;
  const time = now.getTime();
  const today = jakartaDate(now);
  /** A moment on an earlier day, or this many minutes before now. */
  const daysAgo = (days: number, clock: string) => atJakarta(addDays(today, -days), clock).getTime();
  const iso = (value: number) => new Date(value).toISOString();

  const discussion_posts: {
    id: string;
    created_at: string;
    class_id: string | null;
    group_id: string | null;
    parent_id: string | null;
    author_id: string;
    title: string | null;
    body: string;
    best_answer_id: string | null;
  }[] = [];
  const conversations: {
    id: string;
    created_at: string;
    first_id: string;
    second_id: string;
    first_read_at: string | null;
    second_read_at: string | null;
  }[] = [];
  const messages: { id: string; created_at: string; conversation_id: string; sender_id: string; body: string }[] = [];
  const notifications: {
    id: string;
    created_at: string;
    profile_id: string;
    message_key: string;
    params: Record<string, string | number | Localized>;
    href: string;
    read_at: string | null;
  }[] = [];
  const notify = (
    profile_id: string,
    at: number,
    message_key: string,
    params: (typeof notifications)[number]["params"],
    href: string,
  ) =>
    notifications.push({ id: random.id(), created_at: iso(at), profile_id, message_key, params, href, read_at: null });

  type Line = { author: string; at: number; body: string; isBest?: boolean };
  const addQuestion = (question: Line & { title: string }, answers: readonly Line[]) => {
    const id = random.id();
    const place = { class_id: mainClass.id, group_id: null };
    const rows = answers.map((answer) => ({
      id: random.id(),
      created_at: iso(answer.at),
      ...place,
      parent_id: id,
      author_id: answer.author,
      title: null,
      body: answer.body,
      best_answer_id: null,
    }));
    const best = answers.findIndex(({ isBest }) => isBest);
    discussion_posts.push(
      {
        id,
        created_at: iso(question.at),
        ...place,
        parent_id: null,
        author_id: question.author,
        title: question.title,
        body: question.body,
        best_answer_id: rows[best]?.id ?? null,
      },
      ...rows,
    );
    return id;
  };

  /** The last message may still be unread by the person it was sent to. */
  const addConversation = (one: string, other: string, lines: readonly Line[], isLastUnread: boolean) => {
    const id = random.id();
    const [first_id, second_id] = one < other ? [one, other] : [other, one];
    const last = lines.at(-1)!;
    const readUntil = (person: string) => iso(isLastUnread && last.author !== person ? lines.at(-2)!.at : last.at);
    conversations.push({
      id,
      created_at: iso(lines[0]!.at),
      first_id,
      second_id,
      first_read_at: readUntil(first_id),
      second_read_at: readUntil(second_id),
    });
    for (const line of lines) {
      messages.push({
        id: random.id(),
        created_at: iso(line.at),
        conversation_id: id,
        sender_id: line.author,
        body: line.body,
      });
    }
    if (isLastUnread) {
      const reader = last.author === one ? other : one;
      const role = reader === accounts.lecturer ? "lecturer" : "student";
      notify(reader, last.at, "message_received", { name: nameOf(last.author) }, `/${role}/messages/${last.author}`);
    }
  };

  const { student, finalStudent, lecturer } = accounts;
  addConversation(
    student,
    lecturer,
    [
      {
        author: student,
        at: daysAgo(6, "09:12"),
        body: "Selamat pagi. Apakah saya bisa berkonsultasi soal rencana studi minggu ini?",
      },
      { author: lecturer, at: daysAgo(6, "10:40"), body: "Selamat pagi, Raka. Bisa, silakan datang setelah kelas." },
      { author: student, at: daysAgo(6, "10:52"), body: "Baik, terima kasih banyak." },
      { author: student, at: time - 95 * MINUTE, body: "Satu lagi, apakah saya perlu membawa transkrip sementara?" },
    ],
    true,
  );
  addConversation(
    finalStudent,
    lecturer,
    [
      { author: finalStudent, at: daysAgo(4, "13:05"), body: "Selamat siang. Apakah ada waktu untuk bertemu besok?" },
      { author: lecturer, at: daysAgo(4, "15:30"), body: "Selamat siang. Besok pukul 10.00 di ruang dosen, ya." },
      { author: finalStudent, at: daysAgo(4, "15:41"), body: "Siap, saya datang tepat waktu. Terima kasih." },
    ],
    false,
  );
  const result = { discussion_posts, conversations, messages, notifications };
  if (input.period === "krs") return result;

  const [first, second, third, fourth] = classmates as readonly [string, string, string, string];
  addConversation(
    first,
    student,
    [
      { author: first, at: daysAgo(2, "19:20"), body: "Raka, kamu punya catatan pertemuan minggu lalu?" },
      { author: student, at: daysAgo(2, "19:34"), body: "Ada, besok aku bawa ke kelas." },
      {
        author: first,
        at: time - 50 * MINUTE,
        body: "Makasih! Sekalian belajar bareng di perpustakaan sore ini, mau?",
      },
    ],
    true,
  );

  addQuestion(
    {
      author: second,
      at: daysAgo(12, "20:15"),
      title: "Boleh memakai pustaka tambahan untuk tugas?",
      body: "Saya menemukan pustaka yang mempersingkat pekerjaan. Apakah boleh dipakai, atau harus dikerjakan dari awal?",
    },
    [
      { author: third, at: daysAgo(12, "20:48"), body: "Sepertinya boleh, asal ditulis di laporan." },
      {
        author: lecturer,
        at: daysAgo(11, "08:10"),
        body: "Boleh, dengan dua syarat:\n1. Tulis nama dan versinya di laporan.\n2. Jelaskan bagian mana yang Anda kerjakan sendiri.",
        isBest: true,
      },
      { author: second, at: daysAgo(11, "08:32"), body: "Jelas sekali, terima kasih." },
      // The assistant of this class.
      {
        author: finalStudent,
        at: daysAgo(10, "16:20"),
        body: "Contoh penulisannya ada di slide pertemuan 3. Tanyakan di sini kalau masih ragu.",
      },
    ],
  );
  addQuestion(
    {
      author: lecturer,
      at: daysAgo(8, "16:00"),
      title: "Materi mana yang paling sulit sejauh ini?",
      body: "Tulis satu topik saja. Yang paling banyak disebut akan kita bahas lagi di kelas.",
    },
    [
      { author: fourth, at: daysAgo(8, "17:21"), body: "Metode dan pendekatan. Contohnya masih kurang." },
      { author: first, at: daysAgo(7, "09:03"), body: "Sama, metode dan pendekatan." },
    ],
  );
  // For the demo student: answered, but no best answer yet.
  addQuestion(
    {
      author: student,
      at: daysAgo(3, "18:30"),
      title: "Apa bedanya konsep dasar dan prinsip utama?",
      body: "Di materi pertemuan 2 dan 3 keduanya terlihat mirip. Apa cara mudah untuk membedakannya?",
    },
    [
      {
        author: fourth,
        at: daysAgo(3, "19:05"),
        body: 'Konsep menjawab "apa itu", prinsip menjawab "bagaimana sebaiknya".',
      },
      {
        author: third,
        at: daysAgo(2, "07:45"),
        body: "Coba lihat tabel di halaman terakhir materi pertemuan 3. Di sana keduanya dibandingkan.",
      },
    ],
  );
  // For the demo lecturer: nobody has answered.
  const askedAt = time - 3 * HOUR;
  const title = "Apakah presentasi kelompok dilakukan di kelas?";
  const waiting = addQuestion(
    {
      author: third,
      at: askedAt,
      title,
      body: "Apakah presentasinya tatap muka atau online? Dan berapa menit untuk setiap kelompok?",
    },
    [],
  );
  notify(
    lecturer,
    askedAt,
    "question_asked",
    { course: mainClass.name, section: mainClass.section, title, student: nameOf(third) },
    `/lecturer/classes/${mainClass.id}/discussion/${waiting}`,
  );

  for (const group of input.groups) {
    const [one, two, three] = group.members as readonly [string, string, string];
    const lines: Line[] = [
      {
        author: two,
        at: time - 28 * HOUR,
        body: "Halo semua, pekerjaannya sudah saya bagi di daftar tugas. Tolong dicek ya.",
      },
      { author: one, at: time - 27 * HOUR, body: "Sudah lihat, aku setuju dengan pembagiannya." },
      { author: three, at: time - 26 * HOUR, body: "Aku mulai bagian analisis malam ini." },
      {
        author: two,
        at: time - 70 * MINUTE,
        body: "Ada yang bisa memeriksa ejaan dan daftar pustaka? Bagian itu belum ada yang pegang.",
      },
    ];
    for (const line of lines) {
      discussion_posts.push({
        id: random.id(),
        created_at: iso(line.at),
        class_id: null,
        group_id: group.id,
        parent_id: null,
        author_id: line.author,
        title: null,
        body: line.body,
        best_answer_id: null,
      });
    }
    if (group.members.includes(student)) {
      notify(
        student,
        lines.at(-1)!.at,
        "group_message",
        { title: group.title, number: group.number },
        `/student/classes/${mainClass.id}/assignments/${group.assignmentId}/groups/${group.id}`,
      );
    }
  }
  return result;
}
