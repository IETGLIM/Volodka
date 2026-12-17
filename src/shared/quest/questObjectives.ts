/** Shared semantics for optional quest objectives. */
export interface QuestObjectiveLike {
  readonly id: string;
  readonly optional?: boolean;
}

export function getRequiredQuestObjectives<T extends QuestObjectiveLike>(objectives: readonly T[]): T[] {
  return objectives.filter((objective) => objective.optional !== true);
}

export function findNextRequiredQuestObjective<T extends QuestObjectiveLike>(
  objectives: readonly T[],
  completed: Readonly<Record<string, boolean>>,
): T | undefined {
  return objectives.find((objective) => objective.optional !== true && completed[objective.id] !== true);
}

export function areRequiredQuestObjectivesComplete<T extends QuestObjectiveLike>(
  objectives: readonly T[],
  completed: Readonly<Record<string, boolean>>,
): boolean {
  const required = getRequiredQuestObjectives(objectives);
  return required.length > 0 && required.every((objective) => completed[objective.id] === true);
}

export function calculateRequiredQuestProgress<T extends QuestObjectiveLike>(
  objectives: readonly T[],
  completed: Readonly<Record<string, boolean>>,
): number {
  const required = getRequiredQuestObjectives(objectives);
  if (required.length === 0) return 0;
  const completedCount = required.filter((objective) => completed[objective.id] === true).length;
  return Math.round((completedCount / required.length) * 100);
}
