export const MATH_MASTERY_COURSE = "course_math_01";

export function isMathDraftGeneration(courseId: unknown, action: string): boolean {
  return courseId === MATH_MASTERY_COURSE && action.startsWith("generate_");
}

export interface MathObjective {
  course_id: string;
  target_lesson_id: string;
  skill_id: string;
  title: string;
  title_ru?: string | null;
  description: string;
  description_ru?: string | null;
  status: "locked" | "available" | "in_progress" | "reinforcement" | "completed";
  order_index: number;
  mastery_state: "not_started" | "practicing" | "needs_review" | "mastered";
  is_optional: boolean;
  review_due?: boolean;
}

function isOpenObjective(row: unknown): row is MathObjective {
  if (!row || typeof row !== "object") return false;
  const n = row as Partial<MathObjective>;
  return n.course_id === MATH_MASTERY_COURSE &&
    typeof n.target_lesson_id === "string" && typeof n.skill_id === "string" &&
    typeof n.title === "string" && typeof n.description === "string" &&
    (n.title_ru === undefined || n.title_ru === null || typeof n.title_ru === "string") &&
    (n.description_ru === undefined || n.description_ru === null || typeof n.description_ru === "string") &&
    typeof n.order_index === "number" && Number.isFinite(n.order_index) && typeof n.is_optional === "boolean" &&
    (n.review_due === undefined || typeof n.review_due === "boolean") &&
    (n.status === "available" || n.status === "in_progress" || n.status === "reinforcement" || n.status === "completed") &&
    (n.mastery_state === "not_started" || n.mastery_state === "practicing" ||
      n.mastery_state === "needs_review" || n.mastery_state === "mastered");
}

export function selectMathObjective(roadmap: unknown, skillId?: string, lessonId?: string): MathObjective | undefined {
  if (!Array.isArray(roadmap)) return undefined;
  const open = roadmap.filter(isOpenObjective);
  if (lessonId) return open.find((n) => n.target_lesson_id === lessonId && (!skillId || n.skill_id === skillId));
  const matching = (skillId ? open.filter((n) => n.skill_id === skillId) : open)
    .slice()
    .sort((a, b) => a.order_index - b.order_index);
  return (
    matching.find((n) => !n.is_optional && n.status !== "completed") ??
    matching.find((n) => n.review_due === true) ??
    matching.find((n) => n.is_optional && (n.status === "available" || n.status === "in_progress")) ??
    // Everything is completed and nothing is due: anchor tutoring to the most advanced
    // reached topic instead of regressing the learner to the first (Grade 1) node.
    matching.at(-1)
  );
}

export function readMathTutorAnswer(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1) return null;
  const answer = (value as { answer?: unknown }).answer;
  return typeof answer === "string" && answer.trim().length > 0 && answer.length <= 12000 ? answer.trim() : null;
}
