import type { Random } from "./random";

type Session = {
  id: string;
  class_id: string;
  number: number;
  type: string;
  topic: string | null;
  status: string;
  ends_at: string;
};
type Input = {
  random: Random;
  now: Date;
  sessions: readonly Session[];
  /** A class of the demo lecturer. Its latest lecture has no journal yet, so visitors can write one. */
  mainClassId: string;
  /** A class of another lecturer who is behind, for the overview of the admin. */
  lateClassId: string;
};

const LATE_COUNT = 3;
const WRITTEN_AFTER = 90 * 60 * 1000;

/** How the lecture went, by session. */
const COURSE: Record<number, string> = {
  1: "Aturan kelas, cara penilaian, dan rencana satu semester sudah disampaikan.",
  2: "Istilah penting dibahas satu per satu, lalu ditutup dengan kuis lisan.",
  3: "Dua contoh dikerjakan bersama di papan tulis.",
  4: "Kelas daring. Demonstrasi selesai dan latihan dikirim lewat halaman kelas.",
  5: "Mahasiswa mengerjakan tiga soal di kelas, lalu hasilnya dibahas.",
  6: "Kelompok kecil menganalisis satu kasus dan dua kelompok maju.",
  7: "Materi paruh pertama dirangkum, dan contoh soal UTS dibahas.",
  9: "Jawaban UTS dibahas, lalu topik baru dimulai.",
  10: "Contoh dari industri dibahas dalam diskusi kelas.",
  11: "Kelas daring. Setiap mahasiswa mencoba alatnya sendiri.",
  12: "Dua solusi untuk kasus yang sama dibandingkan.",
  13: "Kelompok menyusun bahan presentasi dengan bimbingan.",
  14: "Semua kelompok tampil dan mendapat umpan balik.",
  15: "Semua materi dirangkum, dan contoh soal UAS dibahas.",
};
const NOTES: Record<number, string> = {
  3: "Proyektor mati 15 menit. Contoh terakhir dilanjutkan minggu depan.",
  4: "Beberapa mahasiswa terputus dari kelas daring. Bahan tambahan sudah dibagikan.",
  12: "Waktu kurang, jadi sesi tanya jawab dipindah ke diskusi kelas.",
};

/** Berita Acara Perkuliahan for the lectures that are over, except a few that someone still has to write. */
export function buildJournals({ random, now, sessions, mainClassId, lateClassId }: Input) {
  const over = sessions
    .filter((row) => row.type === "lecture" && row.status !== "cancelled" && Date.parse(row.ends_at) <= now.getTime())
    .toSorted((a, b) => Date.parse(a.ends_at) - Date.parse(b.ends_at));
  const latest = (classId: string, count: number) =>
    over
      .filter(({ class_id }) => class_id === classId)
      .slice(-count)
      .map(({ id }) => id);
  const missing = new Set([...latest(mainClassId, 1), ...latest(lateClassId, LATE_COUNT)]);
  const session_journals = over
    .filter(({ id }) => !missing.has(id))
    .map((row) => {
      const writtenAt = new Date(Math.min(now.getTime(), Date.parse(row.ends_at) + WRITTEN_AFTER)).toISOString();
      return {
        id: random.id(),
        created_at: writtenAt,
        session_id: row.id,
        taught: `${row.topic}. ${COURSE[row.number]!}`,
        note: NOTES[row.number] ?? null,
        updated_at: writtenAt,
      };
    });
  return { session_journals };
}
