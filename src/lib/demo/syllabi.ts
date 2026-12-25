import type { Localized } from "./curriculum";
import type { Random } from "./random";

type Input = {
  random: Random;
  now: Date;
  /** When the lecturers wrote them: before the KRS opened. */
  writtenAt: Date;
  classes: readonly { id: string; name: Localized }[];
  sessions: readonly { id: string; class_id: string; number: number; type: string }[];
  /** A section of the demo lecturer without an RPS, so visitors can copy the one of the other section. */
  emptyClassId: string;
  /** Another lecturer who has not published it yet. */
  draftClassId: string;
};

/** For lecture 1 to 15, without session 8, which is an exam. */
const PLANS: Record<number, { goal: string; activity: string }> = {
  1: { goal: "Menjelaskan tujuan, aturan, dan penilaian kelas", activity: "Penjelasan dosen dan tanya jawab" },
  2: { goal: "Menyebutkan istilah penting dan artinya", activity: "Ceramah singkat dan kuis lisan" },
  3: { goal: "Menjelaskan prinsip utama dengan contoh", activity: "Diskusi berpasangan" },
  4: { goal: "Membandingkan beberapa metode", activity: "Demonstrasi dan latihan daring" },
  5: { goal: "Menyelesaikan soal dengan bimbingan", activity: "Latihan di kelas" },
  6: { goal: "Menerapkan metode pada satu kasus", activity: "Studi kasus dalam kelompok kecil" },
  7: { goal: "Merangkum materi paruh pertama", activity: "Peta konsep dan contoh soal" },
  9: { goal: "Memperbaiki kesalahan yang umum di UTS", activity: "Pembahasan soal" },
  10: { goal: "Menjelaskan penerapan di industri", activity: "Contoh nyata dan diskusi" },
  11: { goal: "Memakai alat yang sesuai untuk masalahnya", activity: "Praktik terbimbing daring" },
  12: { goal: "Menilai kelebihan dan kekurangan sebuah solusi", activity: "Studi kasus dan debat" },
  13: { goal: "Menyusun solusi bersama kelompok", activity: "Kerja kelompok" },
  14: { goal: "Menyampaikan hasil dengan jelas", activity: "Presentasi dan umpan balik" },
  15: { goal: "Menghubungkan semua materi", activity: "Rangkuman dan latihan UAS" },
};

/** The RPS of the classes of this semester. They are there before the KRS, so students can read them first. */
export function buildSyllabi({ random, now, writtenAt, classes, sessions, emptyClassId, draftClassId }: Input) {
  const written = new Date(Math.min(writtenAt.getTime(), now.getTime())).toISOString();
  const planned = classes.filter(({ id }) => id !== emptyClassId);
  const class_syllabi = planned.map(({ id, name }) => ({
    id: random.id(),
    class_id: id,
    description: `Mata kuliah ini membahas ${name.id} dari konsep dasar sampai penerapannya pada kasus nyata. Mahasiswa berlatih lewat tugas, diskusi, dan kerja kelompok.`,
    outcomes: [
      `Menjelaskan konsep dasar dan istilah dalam ${name.id}`,
      "Memilih metode yang sesuai untuk suatu masalah dan memberi alasannya",
      "Menerapkan metode tersebut pada kasus nyata",
      "Bekerja dalam kelompok dan menyampaikan hasilnya dengan jelas",
    ],
    readings: [
      `Tim Dosen Universitas Semesta, Buku Ajar ${name.id}`,
      `Kumpulan soal dan studi kasus ${name.id}, bahan kuliah`,
    ],
    published_at: id === draftClassId ? null : written,
    updated_at: written,
  }));
  const ids = new Set(planned.map(({ id }) => id));
  const session_plans = sessions
    .filter(({ class_id, type }) => type === "lecture" && ids.has(class_id))
    // The draft stops halfway.
    .filter(({ class_id, number }) => class_id !== draftClassId || number < 8)
    .map(({ id, number }) => ({ id: random.id(), session_id: id, ...PLANS[number]! }));
  return { class_syllabi, session_plans };
}
