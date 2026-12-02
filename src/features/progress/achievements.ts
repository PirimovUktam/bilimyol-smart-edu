export function getLearningAchievements(completedLessonCount: number, streakDays: number) {
  return [
    { title: 'progress.firstStep', description: 'progress.firstLesson', earned: completedLessonCount >= 1 },
    { title: 'progress.regular', description: 'progress.sevenDays', earned: streakDays >= 7 },
    { title: 'progress.fiveMilestones', description: 'progress.fiveLessons', earned: completedLessonCount >= 5 },
  ] as const;
}
