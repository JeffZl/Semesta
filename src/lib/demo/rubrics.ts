import type { Random } from "./random";

type Criterion = { title: string; description: string; points: number };

const WRITTEN: readonly Criterion[] = [
  {
    title: "Isi dan analisis",
    description: "Menjawab soal, dengan alasan yang runtut dan contoh yang tepat.",
    points: 50,
  },
  { title: "Sumber", description: "Memakai paling sedikit tiga sumber dan menuliskannya dengan benar.", points: 20 },
  { title: "Bahasa dan susunan", description: "Mudah diikuti, dengan ejaan yang rapi.", points: 30 },
];
const PROJECT: readonly Criterion[] = [
  { title: "Isi", description: "Konsepnya benar dan contohnya nyata.", points: 40 },
  { title: "Kerja kelompok", description: "Pekerjaan terbagi jelas di daftar tugas.", points: 25 },
  { title: "Penyajian", description: "Susunannya runtut dan gambarnya membantu.", points: 20 },
  { title: "Penutup", description: "Ada kesimpulan dan usulan perbaikan.", points: 15 },
];

type Input = {
  random: Random;
  /** Assignments with a rubric. */
  written: readonly { id: string }[];
  projects: readonly { id: string }[];
  submissions: readonly { id: string; assignment_id: string; student_id: string }[];
  reviews: readonly { id: string; submission_id: string; score: number }[];
  members: readonly { assignment_id: string; group_id: string; student_id: string }[];
};

/** Splits a whole score over the criteria. The sum is always the score, and nobody gets more than the limit. */
export function splitScore(score: number, limits: readonly number[]): number[] {
  const points = limits.map((limit) => Math.floor((limit * score) / 100));
  let left = score - points.reduce((sum, value) => sum + value, 0);
  for (let index = 0; left > 0; index = (index + 1) % limits.length) {
    if (points[index]! >= limits[index]!) continue;
    points[index]! += 1;
    left -= 1;
  }
  // A few points from the first to the last criterion, so the work does not look equally good everywhere.
  const last = points.length - 1;
  const shift = Math.min(3, points[0]!, limits[last]! - points[last]!);
  points[0]! -= shift;
  points[last]! += shift;
  return points;
}

/** Rubrics, and the points behind every score that was given with one. */
export function buildRubrics({ random, written, projects, submissions, reviews, members }: Input) {
  const rubric_criteria: ({ id: string; assignment_id: string; number: number } & Criterion)[] = [];
  const rubric_scores: { id: string; review_id: string; criterion_id: string; points: number }[] = [];
  const groupOf = new Map(members.map((row) => [`${row.assignment_id} ${row.student_id}`, row.group_id]));
  const reviewOf = new Map(reviews.map((row) => [row.submission_id, row]));

  const add = (assignmentId: string, criteria: readonly Criterion[]) => {
    const rows = criteria.map((criterion, index) => ({
      id: random.id(),
      assignment_id: assignmentId,
      number: index + 1,
      ...criterion,
    }));
    rubric_criteria.push(...rows);
    const scored = submissions
      .filter(({ assignment_id }) => assignment_id === assignmentId)
      .flatMap((row) => {
        const review = reviewOf.get(row.id);
        return review ? [{ review, group: groupOf.get(`${assignmentId} ${row.student_id}`) ?? row.id }] : [];
      });
    for (const { review, group } of scored) {
      // Everyone keeps the points of the group. A member with another score has less.
      const score = Math.max(...scored.filter((item) => item.group === group).map((item) => item.review.score));
      const points = splitScore(
        score,
        rows.map((row) => row.points),
      );
      rows.forEach((row, index) =>
        rubric_scores.push({ id: random.id(), review_id: review.id, criterion_id: row.id, points: points[index]! }),
      );
    }
  };
  for (const { id } of written) add(id, WRITTEN);
  for (const { id } of projects) add(id, PROJECT);
  return { rubric_criteria, rubric_scores };
}
