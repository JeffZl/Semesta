import { addDays, atJakarta, jakartaDate, jakartaMinutes, type IsoDate } from "@/lib/academic/dates";

import type { DemoAccounts } from "./learning";
import { certificateCode } from "./events";
import type { Random } from "./random";

type Student = { id: string; profile_id: string; advisor_id: string };

type Input = {
  random: Random;
  now: Date;
  accounts: DemoAccounts;
  entryYear: number;
  /** Everyone who entered this year. The first one is the demo account. */
  firstYears: readonly Student[];
  /** Older students. The first one is the demo student, who leads the gugus of the new demo account. */
  mentors: readonly Student[];
  /** The first day of their first semester. */
  firstStartsOn: IsoDate;
  /** Their first semester has not started yet, so the PKKMB is going on right now. */
  isArriving: boolean;
  profileOfLecturer: (lecturerId: string) => string;
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** After this hour the day of today moves to tomorrow, so there is always one to check in to. */
const EVENING = 19 * 60;
const GROUP_SIZE = 12;
const WITHOUT_GROUP = 2;
const CLOSING_AFTER_DAYS = 21;

const DAYS = [
  {
    title: "Hari 1: Mengenal Universitas Semesta",
    from: "07:30",
    to: "15:00",
    location: "Aula Utama, Gedung A",
    bring: "Kartu identitas, alat tulis, dan botol minum",
    wear: "Kemeja putih dan celana atau rok hitam",
  },
  {
    title: "Hari 2: Cara belajar di kampus",
    from: "07:30",
    to: "15:00",
    location: "Auditorium, Gedung B lantai 3",
    bring: "Ponsel yang sudah masuk ke Semesta, untuk latihan mengisi KRS",
    wear: "Kemeja putih dan celana atau rok hitam",
  },
  {
    title: "Hari 3: Keliling kampus dan UKM",
    from: "07:30",
    to: "15:00",
    location: "Lapangan Tengah",
    bring: "Topi, botol minum, dan obat pribadi",
    wear: "Kaus gugus dan sepatu yang nyaman untuk berjalan",
  },
  {
    title: "Inaugurasi",
    from: "08:00",
    to: "21:00",
    location: "Aula Utama, Gedung A",
    bring: "Kartu nama gugus",
    wear: "Batik",
  },
] as const;

const NOTES: readonly { kind: "place" | "question"; title: string; body: string }[] = [
  {
    kind: "place",
    title: "Bagian Akademik, Gedung A lantai 1",
    body: "Untuk masalah KRS, surat keterangan, dan data diri yang salah. Buka Senin sampai Jumat, 08.00 sampai 15.00.",
  },
  {
    kind: "place",
    title: "Bagian Keuangan, Gedung A lantai 1",
    body: "Untuk pertanyaan tentang tagihan, cicilan, dan beasiswa. Bawa NIM Anda.",
  },
  {
    kind: "place",
    title: "Perpustakaan, Gedung C",
    body: "Meminjam buku paling banyak tiga, selama dua minggu. Ruang diskusi di lantai 2 bisa dipakai tanpa memesan.",
  },
  {
    kind: "place",
    title: "Klinik Kampus, sebelah Gedung B",
    body: "Pemeriksaan ringan dan pertolongan pertama. Untuk konseling, tanyakan jadwalnya di meja depan.",
  },
  {
    kind: "place",
    title: "Pusat Bantuan TI, Gedung B lantai 1",
    body: "Untuk akun yang tidak bisa masuk dan sambungan Wi-Fi kampus.",
  },
  {
    kind: "question",
    title: "Kelas yang saya pilih penuh. Apa yang harus saya lakukan?",
    body: "Pilih kelas lain dari mata kuliah yang sama, atau masuk ke daftar tunggu di halaman KRS. Kursi yang kosong diberikan ke orang pertama di antrean.",
  },
  {
    kind: "question",
    title: "Saya sakit dan tidak bisa masuk. Bagaimana caranya izin?",
    body: "Buka pertemuan itu di Jadwal, lalu ajukan izin dengan surat keterangan. Izin yang disetujui tidak dihitung sebagai alpa.",
  },
  {
    kind: "question",
    title: "Berapa kali saya boleh tidak hadir?",
    body: "Paling banyak tiga kali tanpa izin di setiap kelas. Lebih dari itu Anda tidak bisa ikut UAS.",
  },
  {
    kind: "question",
    title: "Kapan saya harus menghubungi dosen wali?",
    body: "Setiap semester sebelum mengisi KRS, dan kapan saja saat kuliah terasa berat. Pesan waktunya di halaman Konsultasi Wali.",
  },
  {
    kind: "question",
    title: "Apa yang terjadi kalau saya tidak lulus satu mata kuliah?",
    body: "Anda mengulang mata kuliah itu saja di semester lain, bukan seluruh semester. Nilai terbaik yang dihitung di IPK.",
  },
];

/** The PKKMB with its groups, who came, and how far everyone is with the first steps. */
export function buildFirstYear(input: Input) {
  const { random, now, accounts, entryYear, firstYears, mentors, firstStartsOn, isArriving } = input;
  const time = now.getTime();
  const iso = (moment: number) => new Date(moment).toISOString();
  const [freshman, ...others] = firstYears as [Student, ...Student[]];
  const today = addDays(jakartaDate(now), jakartaMinutes(now) >= EVENING ? 1 : 0);

  // The closing is a party some weeks later. While classes are running it is always today, so visitors can check in.
  const dates = isArriving
    ? [addDays(today, -2), addDays(today, -1), today, addDays(today, CLOSING_AFTER_DAYS)]
    : [addDays(firstStartsOn, -7), addDays(firstStartsOn, -6), addDays(firstStartsOn, -5), today];
  // On the day that is running, the hours are long enough to try it at any time.
  const hoursOf = (index: number) => (dates[index] === today ? DAYS[3] : DAYS[index]!);
  const preparedAt = atJakarta(addDays(dates[0]!, -5), "10:00").getTime();

  const orientation_days = DAYS.map(({ title, location, bring, wear }, index) => ({
    id: random.id(),
    created_at: iso(preparedAt),
    entry_year: entryYear,
    title,
    starts_at: atJakarta(dates[index]!, hoursOf(index).from).toISOString(),
    ends_at: atJakarta(dates[index]!, hoursOf(index).to).toISOString(),
    location,
    bring,
    wear,
  }));

  const groupCount = Math.min(mentors.length, Math.max(2, Math.round(firstYears.length / GROUP_SIZE)));
  const orientation_groups = Array.from({ length: groupCount }, (_, index) => ({
    id: random.id(),
    created_at: iso(preparedAt),
    entry_year: entryYear,
    number: index + 1,
    mentor_id: mentors[index]!.id,
  }));
  const orientation_members = [freshman, ...random.shuffle(others).slice(0, -WITHOUT_GROUP)].map((student, index) => ({
    id: random.id(),
    created_at: iso(preparedAt + HOUR),
    group_id: orientation_groups[index % groupCount]!.id,
    student_id: student.id,
  }));

  const orientation_attendance: { id: string; day_id: string; student_id: string; checked_in_at: string }[] = [];
  for (const student of firstYears) {
    const isAbsentMinded = student !== freshman && random.next() < 0.3;
    for (const day of orientation_days) {
      const start = Date.parse(day.starts_at);
      const isOver = Date.parse(day.ends_at) <= time;
      const comes =
        student === freshman ? isOver : isOver ? !isAbsentMinded || random.next() < 0.5 : random.next() < 0.5;
      const arrivesAt = start - 0.6 * HOUR + random.next() * HOUR;
      if (!comes || arrivesAt > time) continue;
      orientation_attendance.push({
        id: random.id(),
        day_id: day.id,
        student_id: student.id,
        checked_in_at: iso(arrivesAt),
      });
    }
  }
  const orientation_certificates = firstYears.flatMap((student) => {
    const arrivals = orientation_attendance.filter(({ student_id }) => student_id === student.id);
    if (arrivals.length < orientation_days.length) return [];
    return [
      {
        id: random.id(),
        created_at: arrivals
          .map((row) => row.checked_in_at)
          .sort()
          .at(-1)!,
        student_id: student.id,
        code: certificateCode(random),
      },
    ];
  });

  // The demo account still has these two steps to do.
  const someTimeAgo = () => time - DAY - random.next() * 5 * DAY;
  const card_openings = others
    .filter(() => random.next() < 0.7)
    .map((student) => ({ id: random.id(), created_at: iso(someTimeAgo()), student_id: student.id }));
  const conversations: {
    id: string;
    created_at: string;
    first_id: string;
    second_id: string;
    first_read_at: string;
    second_read_at: string;
  }[] = [];
  const messages: { id: string; created_at: string; conversation_id: string; sender_id: string; body: string }[] = [];
  for (const student of others.filter(() => random.next() < 0.6)) {
    const advisor = input.profileOfLecturer(student.advisor_id);
    const [first_id, second_id] = [student.profile_id, advisor].sort() as [string, string];
    const askedAt = someTimeAgo();
    const answeredAt = askedAt + 3 * HOUR;
    const id = random.id();
    conversations.push({
      id,
      created_at: iso(askedAt),
      first_id,
      second_id,
      first_read_at: iso(answeredAt),
      second_read_at: iso(answeredAt),
    });
    const say = (sender_id: string, at: number, body: string) =>
      messages.push({ id: random.id(), created_at: iso(at), conversation_id: id, sender_id, body });
    say(
      student.profile_id,
      askedAt,
      "Selamat siang, saya mahasiswa wali yang baru. Apakah ada yang perlu saya siapkan sebelum bertemu?",
    );
    say(advisor, answeredAt, "Selamat datang di Semesta. Cukup bawa KRS dan pertanyaan Anda.");
  }

  const campus_notes = NOTES.map((note, index) => ({
    id: random.id(),
    created_at: iso(preparedAt),
    position: index + 1,
    ...note,
  }));

  const ownGroup = orientation_groups[0]!;
  const toldAt = preparedAt + HOUR;
  const read_at = time - toldAt > 7 * DAY ? iso(toldAt + 5 * HOUR) : null;
  const notifications = [
    {
      profile_id: accounts.freshman,
      message_key: "orientation_group",
      params: { number: ownGroup.number },
      href: "/student/first-year?view=orientation",
    },
    {
      profile_id: accounts.student,
      message_key: "orientation_mentor",
      params: { number: ownGroup.number, year: entryYear },
      href: "/student/notifications",
    },
  ].map((row) => ({ id: random.id(), created_at: iso(toldAt), read_at, ...row }));

  return {
    orientation_days,
    orientation_groups,
    orientation_members,
    orientation_attendance,
    orientation_certificates,
    card_openings,
    campus_notes,
    conversations,
    messages,
    notifications,
  };
}
