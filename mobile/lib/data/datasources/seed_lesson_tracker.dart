class SeedLessonMaterializationTracker {
  SeedLessonMaterializationTracker._();

  static int _permutedCount = 0;

  static int get permutedCount => _permutedCount;

  static void record(String lessonId) {
    _permutedCount += 1;
  }
}

void recordSeedLessonPermutation(String lessonId) {
  SeedLessonMaterializationTracker.record(lessonId);
}
