/** Preserve each student's class rank when a search narrows the visible rows. */
export function rankExamResults<T extends {
  percentage: number;
  total_obtained_marks: number;
  student_user_id: string;
}>(results: T[]): Array<{ result: T; rank: number }> {
  return [...results]
    .sort((a, b) => Number(b.percentage) - Number(a.percentage) ||
      Number(b.total_obtained_marks) - Number(a.total_obtained_marks) ||
      a.student_user_id.localeCompare(b.student_user_id))
    .map((result, index) => ({ result, rank: index + 1 }));
}
