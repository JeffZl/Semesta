import { addDays, atJakarta, jakartaDate, jakartaMinutes } from "@/lib/academic/dates";
import type { EventKind } from "@/lib/academic/events";

import { SEED_FOLDER, type DemoAccounts } from "./learning";
import type { Random } from "./random";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** After this hour the event of today moves to tomorrow, so there is always one to look forward to. */
const EVENING = 19 * 60;
const CODE_LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** The files are in src/lib/demo/posters, and Reset puts them in storage. */
export const POSTERS = [
  "pameran-karya",
  "seminar-ai",
  "workshop-ui",
  "paduan-suara",
  "seminar-siber",
  "workshop-data",
] as const;
export const posterPath = (name: (typeof POSTERS)[number]) => `${SEED_FOLDER}${name}.jpg`;

type Plan = {
  poster: (typeof POSTERS)[number];
  title: string;
  description: string;
  kind: EventKind;
  speaker: string | null;
  location: string;
  /** Days from today. */
  day: number;
  from: string;
  to: string;
  /** Registration closes this many hours before the start. */
  closesBefore: number;
  quota: number;
  /** How many people registered, together with the demo accounts below. */
  registered: number;
  accounts: readonly (keyof DemoAccounts)[];
};

const PLANS: readonly Plan[] = [
  {
    poster: "pameran-karya",
    title: "Pameran Karya Mahasiswa",
    description:
      "Lihat aplikasi, desain, dan rencana bisnis buatan mahasiswa dari semua program studi. Datang kapan saja selama pameran buka, lalu pilih karya favorit Anda.\n\nPanitia mencatat kehadiran di meja depan.",
    kind: "ukm",
    speaker: null,
    location: "Aula Utama, Gedung A",
    day: 0,
    from: "08:00",
    to: "21:00",
    closesBefore: 0,
    quota: 120,
    registered: 46,
    accounts: ["student", "finalStudent", "lecturer"],
  },
  {
    poster: "seminar-ai",
    title: "Kecerdasan Buatan di Tempat Kerja",
    description:
      "Apa yang berubah saat perusahaan memakai kecerdasan buatan setiap hari? Pembicara membagikan tiga proyek nyata, termasuk satu yang gagal.\n\nTerbuka untuk semua program studi. Tidak perlu bisa pemrograman.",
    kind: "seminar",
    speaker: "Dr. Laras Wijayanti",
    location: "Auditorium, Gedung B lantai 3",
    day: 5,
    from: "13:00",
    to: "15:30",
    closesBefore: 24,
    quota: 150,
    registered: 41,
    accounts: [],
  },
  {
    poster: "workshop-ui",
    title: "Workshop Desain Antarmuka",
    description:
      "Setengah hari berlatih merancang layar aplikasi, dari sketsa sampai prototipe yang bisa dicoba. Bawa laptop sendiri.\n\nPeserta bekerja berpasangan dan mendapat masukan langsung.",
    kind: "workshop",
    speaker: "Yoga Hermawan, M.Ds.",
    location: "Lab Komputer 3",
    day: 9,
    from: "09:00",
    to: "13:00",
    closesBefore: 48,
    // One place left, so visitors can see how a quota fills up.
    quota: 25,
    registered: 24,
    accounts: [],
  },
  {
    poster: "paduan-suara",
    title: "Latihan Terbuka Paduan Suara",
    description:
      "Ikut bernyanyi bersama UKM Paduan Suara. Tidak ada audisi, dan pemula dipersilakan. Latihan ditutup dengan penampilan singkat.",
    kind: "ukm",
    speaker: null,
    location: "Ruang Musik, Gedung C",
    day: 12,
    from: "16:00",
    to: "18:00",
    closesBefore: 24,
    quota: 30,
    registered: 30,
    accounts: [],
  },
  {
    poster: "seminar-siber",
    title: "Keamanan Siber untuk Semua",
    description:
      "Cara mengenali penipuan daring, membuat kata sandi yang baik, dan menjaga data pribadi. Disertai contoh pesan palsu yang sering beredar.",
    kind: "seminar",
    speaker: "Bagas Prakoso, M.Kom.",
    location: "Auditorium, Gedung B lantai 3",
    day: -12,
    from: "10:00",
    to: "12:00",
    closesBefore: 24,
    quota: 150,
    registered: 58,
    accounts: ["student", "finalStudent", "graduate", "lecturer"],
  },
  {
    poster: "workshop-data",
    title: "Belajar Mengolah Data dari Nol",
    description:
      "Mengubah tabel yang berantakan menjadi grafik yang mudah dibaca. Semua latihan memakai data contoh yang disediakan panitia.",
    kind: "workshop",
    speaker: "Nadia Kusumawardani, M.Stat.",
    location: "Lab Komputer 1",
    day: -26,
    from: "09:00",
    to: "15:00",
    closesBefore: 48,
    quota: 30,
    registered: 27,
    accounts: ["finalStudent", "graduate"],
  },
];

type Input = {
  random: Random;
  now: Date;
  accounts: DemoAccounts;
  /** Everyone who may join: students and lecturers, without the demo accounts. */
  people: readonly string[];
};

/** As new_certificate_code in the database, but the same for the same seed. */
export const certificateCode = (random: Random) =>
  Array.from({ length: 12 }, () => CODE_LETTERS[Math.floor(random.next() * CODE_LETTERS.length)]).join("");

/** Six events around today: one today, three to register for, and two that are over. */
export function buildEvents({ random, now, accounts, people }: Input) {
  const time = now.getTime();
  const today = addDays(jakartaDate(now), jakartaMinutes(now) >= EVENING ? 1 : 0);
  const iso = (moment: number) => new Date(moment).toISOString();
  const event_registrations: {
    id: string;
    created_at: string;
    event_id: string;
    profile_id: string;
    checked_in_at: string | null;
    certificate_code: string | null;
  }[] = [];

  const events = PLANS.map((plan) => {
    const id = random.id();
    const date = addDays(today, plan.day);
    const start = atJakarta(date, plan.from).getTime();
    const end = atJakarta(date, plan.to).getTime();
    const createdAt = Math.min(start, time) - 14 * DAY;
    const closesAt = start - plan.closesBefore * HOUR;

    const own = plan.accounts.map((key) => accounts[key]);
    const others = random.shuffle(people).slice(0, plan.registered - own.length);
    for (const profileId of [...own, ...others]) {
      const registeredAt = createdAt + random.next() * (Math.min(closesAt, time) - createdAt);
      // The demo accounts still have to check in today. They came to everything that is over.
      const comes = own.includes(profileId) ? end <= time : random.next() < 0.85;
      const arrivesAt = start - 0.4 * HOUR + random.next() * Math.min(end - start, 5 * HOUR) * 0.8;
      const isHere = comes && arrivesAt <= time;
      event_registrations.push({
        id: random.id(),
        created_at: iso(registeredAt),
        event_id: id,
        profile_id: profileId,
        checked_in_at: isHere ? iso(arrivesAt) : null,
        certificate_code: isHere ? certificateCode(random) : null,
      });
    }
    return {
      id,
      created_at: iso(createdAt),
      title: plan.title,
      description: plan.description,
      kind: plan.kind,
      speaker: plan.speaker,
      location: plan.location,
      starts_at: iso(start),
      ends_at: iso(end),
      quota: plan.quota,
      registration_closes_at: iso(closesAt),
      poster_path: posterPath(plan.poster),
    };
  });

  return { events, event_registrations };
}
