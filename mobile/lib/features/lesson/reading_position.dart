import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../domain/entities/lesson.dart';

class LessonReadingPositionStore {
  static String primaryKey(String lessonId) => 'bilimyol-reading:$lessonId';

  static String tupleKey(String accountId, String courseId, String lessonId) =>
      'bilimyol-reading:${jsonEncode([accountId, courseId, lessonId])}';

  static int maxSafeStepIndex(Lesson lesson) {
    if (lesson.steps.isEmpty) return 0;
    final firstExercise = lesson.steps.indexWhere(
      (step) =>
          step.type == LessonStepType.interactiveQuestion ||
          step.physicsLab != null ||
          step.computerActivity != null,
    );
    if (firstExercise >= 0) return firstExercise;
    return lesson.steps.length - 1;
  }

  static int clampStepIndex(
    Lesson lesson,
    int? rawIndex, {
    bool unrestricted = false,
  }) {
    if (rawIndex == null || lesson.steps.isEmpty) return 0;
    final maxSafe = unrestricted
        ? lesson.steps.length - 1
        : maxSafeStepIndex(lesson);
    if (rawIndex < 0) return 0;
    if (rawIndex > maxSafe) return maxSafe;
    return rawIndex;
  }

  static bool _isWidgetTestBinding() {
    try {
      return WidgetsBinding.instance.runtimeType.toString().contains(
        'TestWidgetsFlutterBinding',
      );
    } catch (_) {
      return false;
    }
  }

  static Future<SharedPreferences?> getPrefsSafe([
    Future<SharedPreferences> Function()? provider,
  ]) async {
    try {
      final getInstance = provider ?? SharedPreferences.getInstance;
      final future = getInstance();
      if (provider == null && _isWidgetTestBinding()) {
        SharedPreferences? resolved;
        var done = false;
        unawaited(
          future.then(
            (prefs) {
              resolved = prefs;
              done = true;
            },
            onError: (_, _) {
              done = true;
            },
          ),
        );
        for (var i = 0; i < 32 && !done; i++) {
          await Future<void>.microtask(() {});
        }
        return done ? resolved : null;
      }
      return await future;
    } catch (_) {
      return null;
    }
  }

  static int? _readInt(SharedPreferences prefs, String key) {
    final raw = prefs.get(key);
    if (raw == null) return null;
    if (raw is int) return raw;
    return int.tryParse(raw.toString().trim());
  }

  static Future<int> readStepIndex(
    Lesson lesson, {
    String? accountId,
    bool unrestricted = false,
    Future<SharedPreferences> Function()? preferencesProvider,
  }) async {
    final prefs = await getPrefsSafe(preferencesProvider);
    if (prefs == null) return 0;
    final primary = _readInt(prefs, primaryKey(lesson.id));
    if (primary != null) {
      return clampStepIndex(lesson, primary, unrestricted: unrestricted);
    }
    if (accountId != null && accountId.isNotEmpty) {
      final tupleVal = _readInt(
        prefs,
        tupleKey(accountId, lesson.courseId, lesson.id),
      );
      if (tupleVal != null) {
        return clampStepIndex(lesson, tupleVal, unrestricted: unrestricted);
      }
    }
    return 0;
  }

  static Future<void> saveStepIndex(
    Lesson lesson,
    int stepIndex, {
    String? accountId,
    bool unrestricted = false,
    Future<SharedPreferences> Function()? preferencesProvider,
  }) async {
    final prefs = await getPrefsSafe(preferencesProvider);
    if (prefs == null) return;
    final clamped = clampStepIndex(
      lesson,
      stepIndex,
      unrestricted: unrestricted,
    );
    try {
      await prefs.setString(primaryKey(lesson.id), clamped.toString());
      if (accountId != null && accountId.isNotEmpty) {
        await prefs.setString(
          tupleKey(accountId, lesson.courseId, lesson.id),
          clamped.toString(),
        );
      }
    } catch (_) {
      // Best-effort reading checkpoint persistence.
    }
  }

  static Future<void> clearStepIndex(
    Lesson lesson, {
    String? accountId,
    Future<SharedPreferences> Function()? preferencesProvider,
  }) async {
    final prefs = await getPrefsSafe(preferencesProvider);
    if (prefs == null) return;
    try {
      await prefs.remove(primaryKey(lesson.id));
      if (accountId != null && accountId.isNotEmpty) {
        await prefs.remove(tupleKey(accountId, lesson.courseId, lesson.id));
      }
    } catch (_) {
      // Best-effort cleanup.
    }
  }
}
