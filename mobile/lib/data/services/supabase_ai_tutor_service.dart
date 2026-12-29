import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'i_ai_tutor_service.dart';
import 'demo_ai_tutor_service.dart';
import '../../core/config/supabase_config.dart';
import '../../core/l10n/uzbek_alphabet.dart';

/// Raised when the AI edge function is reachable but refuses or fails the chat
/// request. Chat has no deterministic fallback content, so the UI must surface
/// a clear, recoverable error instead of pretending the AI answered.
class AITutorUnavailableException implements Exception {
  final String message;
  final int? statusCode;
  const AITutorUnavailableException(this.message, {this.statusCode});
  @override
  String toString() => message;
}

class SupabaseAITutorService implements IAITutorService {
  DemoAITutorService? _fallbackService;

  DemoAITutorService _requireFallbackService() {
    if (!SupabaseConfig.kIncludeInMemoryBanks) {
      throw const AITutorUnavailableException(
        'Yölçi AI xizmatiga ulanib bölmadi. Internet aloqasini tekşirib qayta urinib köring.',
      );
    }
    return _fallbackService ??= DemoAITutorService();
  }

  static bool _indicatesSuspended(Object? details, String? reason) {
    final raw = '${details ?? ''} ${reason ?? ''}'.toLowerCase();
    return raw.contains('suspended') ||
        raw.contains('account_status') ||
        raw.contains('töxtatilgan') ||
        raw.contains('to‘xtatilgan') ||
        raw.contains('приостановлен');
  }

  static AITutorUnavailableException mapHttpStatus(
    int status, {
    required bool isRu,
    Object? details,
    String? reason,
  }) {
    if (status == 429) {
      return AITutorUnavailableException(
        isRu
            ? 'Дневной лимит запросов Yölçi AI исчерпан. Попробуйте снова завтра.'
            : 'Kunlik Yölçi AI sörovlar limiti tugadi. Ertaga qayta urinib köring.',
        statusCode: status,
      );
    }
    if (status == 401 || status == 403) {
      if (_indicatesSuspended(details, reason)) {
        return AITutorUnavailableException(
          isRu
              ? 'Ваш аккаунт временно приостановлен. Обратитесь к администрации.'
              : 'Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning.',
          statusCode: status,
        );
      }
      return AITutorUnavailableException(
        isRu
            ? 'Сессия истекла или доступ ограничен. Войдите в аккаунт снова.'
            : 'Sessiyangiz muddati tugagan yoki ruxsat çeklangan. Qayta tizimga kiring.',
        statusCode: status,
      );
    }
    if (status >= 500) {
      return AITutorUnavailableException(
        isRu
            ? 'Сервер Yölçi AI временно недоступен. Попробуйте чуть позже.'
            : 'Yölçi AI serveri vaqtinça band. Birozdan söng qayta urinib köring.',
        statusCode: status,
      );
    }
    return AITutorUnavailableException(
      isRu
          ? 'Yölçi AI пока не смог обработать запрос. Попробуйте ещё раз.'
          : 'Yölçi AI sörovni bajara olmadi. Qayta urinib köring.',
      statusCode: status,
    );
  }

  static AITutorUnavailableException mapError(
    Object err, {
    required bool isRu,
  }) {
    if (err is AITutorUnavailableException) return err;
    if (err is FunctionException) {
      return mapHttpStatus(
        err.status,
        isRu: isRu,
        details: err.details,
        reason: err.reasonPhrase,
      );
    }
    if (err is AuthException) {
      return mapHttpStatus(401, isRu: isRu, reason: err.message);
    }
    if (err is TimeoutException || err is SocketException) {
      return AITutorUnavailableException(
        isRu
            ? 'Не удалось подключиться к Yölçi AI. Проверьте интернет-соединение и попробуйте снова.'
            : 'Yölçi AI xizmatiga ulanib bölmadi. Internet aloqasini tekşirib qayta urinib köring.',
      );
    }
    return AITutorUnavailableException(
      isRu
          ? 'Не удалось подключиться к Yölçi AI. Проверьте интернет и попробуйте снова.'
          : 'Yölçi AI xizmatiga ulanib bölmadi. Internet aloqasini tekşirib qayta urinib köring.',
    );
  }

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async {
    final isRu = request.language == 'ru';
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
          'language': isRu ? 'ru' : 'uz',
        },
      );

      if (res.status >= 400) {
        throw mapHttpStatus(res.status, isRu: isRu, details: res.data);
      }

      final data = res.data;
      if (data != null && data is Map<String, dynamic>) {
        String norm(String val) =>
            isRu ? val : updatedCourseText(val, request.courseId);
        return AIExplanationResponse(
          tutorName: isRu
              ? (data['tutorName'] ?? 'Yölçi AI')
              : updatedUzbekSpelling((data['tutorName'] ?? 'Yölçi AI').toString()),
          title: norm((data['title'] ?? 'Xatoni tahlil qiliş').toString()),
          explanation: norm(
            (data['explanation'] ??
                    'Siz tanlagan javob (${request.selectedOption}) töğri emas.')
                .toString(),
          ),
          remediationStep: norm(
            (data['remediationStep'] ??
                    'Mavzuni qadamma-qadam takrorlaş tavsiya etiladi.')
                .toString(),
          ),
          suggestedAction: norm(
            (data['suggestedAction'] ??
                    'Keling, uşbu mavzuni qisqa maşq bilan mustahkamlaymiz.')
                .toString(),
          ),
          isDeterministicFallback: data['isDeterministicFallback'] == true,
        );
      }

      if (!SupabaseConfig.kIncludeInMemoryBanks ||
          SupabaseConfig.hasRemoteConfiguration) {
        throw AITutorUnavailableException(
          isRu
              ? 'Yölçi AI пока не смог ответить. Пожалуйста, попробуйте ещё раз.'
              : 'Yölçi AI hozirça javob bera olmadi. Iltimos, qayta urinib köring.',
        );
      }
      debugPrint(
        '[AITutor] explainMistake returned no usable payload — using deterministic fallback.',
      );
      return _requireFallbackService().explainMistake(request);
    } catch (err) {
      if (!SupabaseConfig.kIncludeInMemoryBanks ||
          SupabaseConfig.hasRemoteConfiguration) {
        throw mapError(err, isRu: isRu);
      }
      debugPrint(
        '[AITutor] explainMistake failed ($err) — using deterministic fallback.',
      );
      return _requireFallbackService().explainMistake(request);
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
          'topic': request.topic,
          'level': request.level,
          'difficulty': request.difficulty,
          'questionCount': request.questionCount ?? 5,
          'learnerScore': request.learnerScore,
        },
      );

      if (res.status >= 400) {
        throw mapHttpStatus(res.status, isRu: false, details: res.data);
      }

      final data = res.data;
      if (data != null &&
          data is Map<String, dynamic> &&
          data['title'] != null) {
        final courseId = (data['courseId'] ?? request.courseId).toString();
        final normData = Map<String, dynamic>.from(
          normalizeUzbekJson(data, courseId: courseId) as Map,
        );
        return GeneratedLessonResponse(
          lessonId: normData['lessonId'] ?? 'lesson_gen_${request.skillId}',
          courseId: courseId,
          skillId: normData['skillId'] ?? request.skillId,
          topic: normData['topic'] ?? (request.topic ?? request.skillId),
          level: normData['level'] ?? (request.level ?? 'intermediate'),
          difficulty: normData['difficulty'] ?? (request.difficulty ?? 'medium'),
          title: normData['title'] ?? 'Interaktiv dars',
          summary: normData['summary'] ?? '',
          objective: normData['objective'] ?? '',
          estimatedMinutes: normData['estimatedMinutes'] ?? 15,
          steps: normData['steps'] is List ? normData['steps'] : const [],
          questions: normData['questions'] is List ? normData['questions'] : const [],
          isAiGenerated: normData['isAiGenerated'] == true,
          model: normData['model'] ?? 'gemini-3.6-flash',
        );
      }

      if (!SupabaseConfig.kIncludeInMemoryBanks ||
          SupabaseConfig.hasRemoteConfiguration) {
        throw const AITutorUnavailableException(
          'Dars kontenti hozirça yuklanmadi. Internetni tekşirib qayta urinib köring.',
        );
      }
      debugPrint(
        '[AITutor] generateLesson returned no usable payload — using deterministic fallback.',
      );
      return _requireFallbackService().generateLesson(request);
    } catch (err) {
      if (!SupabaseConfig.kIncludeInMemoryBanks ||
          SupabaseConfig.hasRemoteConfiguration) {
        throw mapError(err, isRu: false);
      }
      debugPrint(
        '[AITutor] generateLesson failed ($err) — using deterministic fallback.',
      );
      return _requireFallbackService().generateLesson(request);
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
          'courseId': request.courseId,
          'skillId': request.skillId,
          'lessonId': request.lessonId,
          'topic': request.topic,
          if (request.questionId != null) 'questionId': request.questionId,
          if (request.questionPrompt != null)
            'questionPrompt': request.questionPrompt,
          if (request.questionSkillId != null)
            'questionSkillId': request.questionSkillId,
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

      if (res.status >= 400) {
        throw mapHttpStatus(res.status, isRu: isRu, details: res.data);
      }

      final data = res.data;
      if (data is Map<String, dynamic> &&
          data['isAiGenerated'] == true &&
          data['isDeterministicFallback'] != true &&
          data['answer'] is String &&
          (data['answer'] as String).trim().isNotEmpty) {
        final rawAns = data['answer'] as String;
        final cid = request.courseId;
        final ans = isRu
            ? rawAns
            : (cid != null && cid.isNotEmpty
                  ? updatedCourseText(rawAns, cid)
                  : updatedUzbekSpelling(rawAns));
        return AskTutorResponse(
          tutorName: isRu
              ? (data['tutorName'] ?? 'Yölçi AI')
              : updatedUzbekSpelling((data['tutorName'] ?? 'Yölçi AI').toString()),
          answer: ans,
          isAiGenerated: data['isAiGenerated'] == true,
          isDeterministicFallback: data['isDeterministicFallback'] == true,
        );
      }

      throw AITutorUnavailableException(
        isRu
            ? 'Yölçi AI пока не смог ответить. Пожалуйста, попробуйте ещё раз.'
            : 'Yölçi AI hozirça javob bera olmadi. Iltimos, qayta urinib köring.',
      );
    } on AITutorUnavailableException {
      rethrow;
    } catch (err) {
      debugPrint('[AITutor] askTutor failed: $err');
      throw mapError(err, isRu: isRu);
    }
  }
}
