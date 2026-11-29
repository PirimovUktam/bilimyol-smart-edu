import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'i_ai_tutor_service.dart';
import 'demo_ai_tutor_service.dart';
import '../../core/config/supabase_config.dart';

/// Raised when the AI edge function is reachable but refuses or fails the chat
/// request. Chat has no deterministic fallback content, so the UI must surface
/// a clear, recoverable error instead of pretending the AI answered.
class AITutorUnavailableException implements Exception {
  final String message;
  const AITutorUnavailableException(this.message);
  @override
  String toString() => message;
}

class SupabaseAITutorService implements IAITutorService {
  final DemoAITutorService _fallbackService = DemoAITutorService();

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async {
    try {
      final client = Supabase.instance.client;
      final session = client.auth.currentSession;
      final token = session?.accessToken;

      final res = await client.functions.invoke(
        'yolchi-tutor',
        headers: token != null ? {'Authorization': 'Bearer $token'} : {},
        body: {
          'action': 'diagnose_mistake',
          'courseId': request.courseId,
          'skillId': request.skillId,
          'questionId': request.questionId,
          'questionText': request.questionText,
          'selectedOption': request.selectedOption,
          'correctOption': request.correctOption,
          'learnerName': request.learnerName,
          if (request.lessonId != null) 'lessonId': request.lessonId,
          if (request.topic != null) 'topic': request.topic,
          'language': request.language == 'ru' ? 'ru' : 'uz',
        },
      );

      final data = res.data;
      if (data != null && data is Map<String, dynamic>) {
        final isDeterministic = data['isDeterministicFallback'] == true;
        final isFallback = data['isFallback'] == true || isDeterministic;
        final rawProvider = (data['provider'] as String?)?.trim();
        final rawModel = (data['model'] as String?)?.trim();
        final provider = (rawProvider != null && rawProvider.isNotEmpty)
            ? rawProvider
            : (isDeterministic ? 'deterministic-fallback' : 'unknown');
        final model = (rawModel != null && rawModel.isNotEmpty)
            ? rawModel
            : (isDeterministic ? 'deterministic-fallback' : 'unknown');
        return AIExplanationResponse(
          tutorName: data['tutorName'] ?? 'Yo‘lchi AI',
          title: data['title'] ?? 'Xatoni tahlil qilish',
          explanation:
              data['explanation'] ??
              'Siz tanlagan javob (${request.selectedOption}) to‘g‘ri emas.',
          remediationStep:
              data['remediationStep'] ??
              'Mavzuni qadamma-qadam takrorlash tavsiya etiladi.',
          suggestedAction:
              data['suggestedAction'] ??
              'Keling, ushbu mavzuni qisqa mashq bilan mustahkamlaymiz.',
          isDeterministicFallback: isDeterministic,
          isFallback: isFallback,
          provider: provider,
          model: model,
          status: (data['status'] as num?)?.toInt(),
          latencyMs: (data['latencyMs'] as num?)?.toInt(),
          errorCategory: data['errorCategory'] as String?,
        );
      }

      if (!SupabaseConfig.isDemoModeActive) {
        throw const AITutorUnavailableException(
          'Yo‘lchi AI hozircha javob bera olmadi. Iltimos, qayta urinib ko‘ring.',
        );
      }
      debugPrint(
        '[AITutor] explainMistake returned no usable payload — using deterministic fallback.',
      );
      return _fallbackService.explainMistake(request);
    } catch (err) {
      if (!SupabaseConfig.isDemoModeActive) {
        if (err is AITutorUnavailableException) rethrow;
        throw const AITutorUnavailableException(
          'Yo‘lchi AI xizmatiga ulanib bo‘lmadi. Internetni tekshirib qayta urinib ko‘ring.',
        );
      }
      debugPrint(
        '[AITutor] explainMistake failed ($err) — using deterministic fallback.',
      );
      return _fallbackService.explainMistake(request);
    }
  }

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) async {
    try {
      final client = Supabase.instance.client;
      final session = client.auth.currentSession;
      final token = session?.accessToken;

      final res = await client.functions.invoke(
        'yolchi-tutor',
        headers: token != null ? {'Authorization': 'Bearer $token'} : {},
        body: {
          'action': 'generate_lesson',
          'courseId': request.courseId,
          'skillId': request.skillId,
          if (request.topic != null && request.topic!.trim().isNotEmpty)
            'topic': request.topic!.trim(),
          if (request.level != null && request.level!.trim().isNotEmpty)
            'level': request.level!.trim(),
          if (request.difficulty != null &&
              request.difficulty!.trim().isNotEmpty)
            'difficulty': request.difficulty!.trim(),
          'questionCount': request.questionCount ?? 5,
          if (request.learnerScore != null)
            'learnerScore': request.learnerScore,
          if (request.recentMistakes.isNotEmpty)
            'recentMistakes': request.recentMistakes,
          'language': request.language == 'ru' ? 'ru' : 'uz',
        },
      );

      final data = res.data;
      if (data != null &&
          data is Map<String, dynamic> &&
          data['title'] != null) {
        final isDeterministic = data['isDeterministicFallback'] == true;
        final isFallback = data['isFallback'] == true || isDeterministic;
        final rawProvider = (data['provider'] as String?)?.trim();
        final rawModel = (data['model'] as String?)?.trim();
        final provider = (rawProvider != null && rawProvider.isNotEmpty)
            ? rawProvider
            : (isDeterministic ? 'deterministic-fallback' : 'unknown');
        final model = (rawModel != null && rawModel.isNotEmpty)
            ? rawModel
            : (isDeterministic ? 'deterministic-fallback' : 'unknown');
        return GeneratedLessonResponse(
          lessonId: data['lessonId'] ?? 'lesson_gen_${request.skillId}',
          courseId: data['courseId'] ?? request.courseId,
          skillId: data['skillId'] ?? request.skillId,
          topic: data['topic'] ?? (request.topic ?? request.skillId),
          level: data['level'] ?? (request.level ?? 'intermediate'),
          difficulty: data['difficulty'] ?? (request.difficulty ?? 'medium'),
          title: data['title'] ?? 'Interaktiv dars',
          summary: data['summary'] ?? '',
          objective: data['objective'] ?? '',
          estimatedMinutes: data['estimatedMinutes'] ?? 15,
          steps: data['steps'] is List ? data['steps'] : const [],
          questions: data['questions'] is List ? data['questions'] : const [],
          isAiGenerated: data['isAiGenerated'] == true,
          isFallback: isFallback,
          isDeterministicFallback: isDeterministic,
          isFormativeOnly: data['isFormativeOnly'] != false,
          provider: provider,
          model: model,
          status: (data['status'] as num?)?.toInt(),
          latencyMs: (data['latencyMs'] as num?)?.toInt(),
          errorCategory: data['errorCategory'] as String?,
        );
      }

      if (!SupabaseConfig.isDemoModeActive) {
        throw const AITutorUnavailableException(
          'Dars kontenti hozircha yuklanmadi. Internetni tekshirib qayta urinib ko‘ring.',
        );
      }
      debugPrint(
        '[AITutor] generateLesson returned no usable payload — using deterministic fallback.',
      );
      return _fallbackService.generateLesson(request);
    } catch (err) {
      if (!SupabaseConfig.isDemoModeActive) {
        if (err is AITutorUnavailableException) rethrow;
        throw const AITutorUnavailableException(
          'Dars kontenti xizmatiga ulanib bo‘lmadi. Internetni tekshirib qayta urinib ko‘ring.',
        );
      }
      debugPrint(
        '[AITutor] generateLesson failed ($err) — using deterministic fallback.',
      );
      return _fallbackService.generateLesson(request);
    }
  }

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    final isRu = request.language == 'ru';
    final message = request.message.trim();
    if (message.isEmpty) {
      throw AITutorUnavailableException(
        isRu ? 'Пожалуйста, введите ваш вопрос.' : 'Iltimos, savolingizni yozing.',
      );
    }

    try {
      final client = Supabase.instance.client;
      final session = client.auth.currentSession;
      final token = session?.accessToken;

      final res = await client.functions.invoke(
        'yolchi-tutor',
        headers: token != null ? {'Authorization': 'Bearer $token'} : {},
        body: {
          'action': 'askTutor',
          'message': message,
          if (request.courseId != null && request.courseId!.trim().isNotEmpty)
            'courseId': request.courseId!.trim(),
          if (request.skillId != null && request.skillId!.trim().isNotEmpty)
            'skillId': request.skillId!.trim(),
          if (request.lessonId != null && request.lessonId!.trim().isNotEmpty)
            'lessonId': request.lessonId!.trim(),
          if (request.topic != null && request.topic!.trim().isNotEmpty)
            'topic': request.topic!.trim(),
          if (request.questionId != null &&
              request.questionId!.trim().isNotEmpty)
            'questionId': request.questionId!.trim(),
          if (request.questionPrompt != null &&
              request.questionPrompt!.trim().isNotEmpty)
            'questionPrompt': request.questionPrompt!.trim(),
          if (request.questionSkillId != null &&
              request.questionSkillId!.trim().isNotEmpty)
            'questionSkillId': request.questionSkillId!.trim(),
          if (request.learnerScore != null) 'learnerScore': request.learnerScore,
          if (request.recentMistakes.isNotEmpty)
            'recentMistakes': request.recentMistakes,
          'language': isRu ? 'ru' : 'uz',
          'history': [
            for (final turn in request.history)
              {'sender': turn.sender, 'text': turn.text},
          ],
        },
      );

      final data = res.data;
      if (data is Map<String, dynamic> &&
          data['isAiGenerated'] == true &&
          data['isDeterministicFallback'] != true &&
          data['answer'] is String &&
          (data['answer'] as String).trim().isNotEmpty) {
        final rawProvider = (data['provider'] as String?)?.trim();
        final rawModel = (data['model'] as String?)?.trim();
        return AskTutorResponse(
          tutorName: data['tutorName'] ?? 'Yo‘lchi AI',
          answer: data['answer'] as String,
          isAiGenerated: data['isAiGenerated'] == true,
          isFallback: data['isFallback'] == true,
          isDeterministicFallback: data['isDeterministicFallback'] == true,
          provider: (rawProvider != null && rawProvider.isNotEmpty)
              ? rawProvider
              : 'unknown',
          model: (rawModel != null && rawModel.isNotEmpty) ? rawModel : 'unknown',
          status: (data['status'] as num?)?.toInt(),
          latencyMs: (data['latencyMs'] as num?)?.toInt(),
          errorCategory: data['errorCategory'] as String?,
        );
      }

      throw AITutorUnavailableException(
        isRu
            ? 'Yo‘lchi AI пока не смог ответить. Пожалуйста, попробуйте ещё раз.'
            : 'Yo‘lchi AI hozircha javob bera olmadi. Iltimos, qayta urinib ko‘ring.',
      );
    } on AITutorUnavailableException {
      rethrow;
    } catch (err) {
      debugPrint('[AITutor] askTutor failed: $err');
      throw AITutorUnavailableException(
        isRu
            ? 'Не удалось подключиться к Yo‘lchi AI. Проверьте интернет и попробуйте снова.'
            : 'Yo‘lchi AI xizmatiga ulanib bo‘lmadi. Internet aloqasini tekshirib qayta urinib ko‘ring.',
      );
    }
  }
}
