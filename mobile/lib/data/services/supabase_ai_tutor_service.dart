import 'dart:async';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'i_ai_tutor_service.dart';
import 'demo_ai_tutor_service.dart';
import '../../core/config/supabase_config.dart';
import '../../core/l10n/app_strings.dart';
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

typedef TutorFunctionInvoker =
    Future<FunctionResponse> Function(
      String functionName, {
      Map<String, String>? headers,
      Object? body,
    });

class SupabaseAITutorService implements IAITutorService {
  @visibleForTesting
  final TutorFunctionInvoker? invokeOverride;
  DemoAITutorService? _fallbackService;

  SupabaseAITutorService({@visibleForTesting this.invokeOverride});

  static String normalizeLanguage(String? language) =>
      language == 'ru' || language == 'en' ? language! : 'uz';

  Future<FunctionResponse> _invokeTutor(Map<String, dynamic> body) {
    final override = invokeOverride;
    if (override != null) {
      return override('yolchi-tutor', body: body);
    }
    final client = Supabase.instance.client;
    final token = client.auth.currentSession?.accessToken;
    return client.functions.invoke(
      'yolchi-tutor',
      headers: token != null ? {'Authorization': 'Bearer $token'} : {},
      body: body,
    );
  }

  DemoAITutorService _requireFallbackService({String language = 'uz'}) {
    if (!SupabaseConfig.kIncludeInMemoryBanks) {
      final s = AppStrings.forCode(language);
      throw AITutorUnavailableException(
        s.pick(
          uz: 'Yölçi AI xizmatiga ulanib bölmadi. Internet aloqasini tekşirib qayta urinib köring.',
          ru: 'Не удалось подключиться к Yölçi AI. Проверьте интернет и попробуйте снова.',
          en: 'Could not reach Yölçi AI. Check your internet connection and try again.',
        ),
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
    String? language,
    Object? details,
    String? reason,
  }) {
    final s = language != null
        ? AppStrings.forCode(language)
        : (isRu ? AppStrings.ru : AppStrings.uz);
    if (status == 429) {
      return AITutorUnavailableException(
        s.pick(
          uz: 'Kunlik Yölçi AI sörovlar limiti tugadi. Ertaga qayta urinib köring.',
          ru: 'Дневной лимит запросов Yölçi AI исчерпан. Попробуйте снова завтра.',
          en: 'Your daily Yölçi AI request limit has been reached. Try again tomorrow.',
        ),
        statusCode: status,
      );
    }
    if (status == 401 || status == 403) {
      if (_indicatesSuspended(details, reason)) {
        return AITutorUnavailableException(
          s.pick(
            uz: 'Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning.',
            ru: 'Ваш аккаунт временно приостановлен. Обратитесь к администрации.',
            en: 'Your account is temporarily suspended. Please contact support.',
          ),
          statusCode: status,
        );
      }
      return AITutorUnavailableException(
        s.pick(
          uz: 'Sessiyangiz muddati tugagan yoki ruxsat çeklangan. Qayta tizimga kiring.',
          ru: 'Сессия истекла или доступ ограничен. Войдите в аккаунт снова.',
          en: 'Your session expired or access is restricted. Please sign in again.',
        ),
        statusCode: status,
      );
    }
    if (status >= 500) {
      return AITutorUnavailableException(
        s.pick(
          uz: 'Yölçi AI serveri vaqtinça band. Birozdan söng qayta urinib köring.',
          ru: 'Сервер Yölçi AI временно недоступен. Попробуйте чуть позже.',
          en: 'Yölçi AI server is temporarily busy. Please try again shortly.',
        ),
        statusCode: status,
      );
    }
    return AITutorUnavailableException(
      s.pick(
        uz: 'Yölçi AI sörovni bajara olmadi. Qayta urinib köring.',
        ru: 'Yölçi AI пока не смог обработать запрос. Попробуйте ещё раз.',
        en: 'Yölçi AI could not process your request. Please try again.',
      ),
      statusCode: status,
    );
  }

  static AITutorUnavailableException mapError(
    Object err, {
    required bool isRu,
    String? language,
  }) {
    final s = language != null
        ? AppStrings.forCode(language)
        : (isRu ? AppStrings.ru : AppStrings.uz);
    if (err is AITutorUnavailableException) return err;
    if (err is FunctionException) {
      return mapHttpStatus(
        err.status,
        isRu: isRu,
        language: language,
        details: err.details,
        reason: err.reasonPhrase,
      );
    }
    if (err is AuthException) {
      return mapHttpStatus(
        401,
        isRu: isRu,
        language: language,
        reason: err.message,
      );
    }
    if (err is TimeoutException || err is SocketException) {
      return AITutorUnavailableException(
        s.pick(
          uz: 'Yölçi AI xizmatiga ulanib bölmadi. Internet aloqasini tekşirib qayta urinib köring.',
          ru: 'Не удалось подключиться к Yölçi AI. Проверьте интернет-соединение и попробуйте снова.',
          en: 'Could not connect to Yölçi AI. Check your internet connection and try again.',
        ),
      );
    }
    return AITutorUnavailableException(
      s.pick(
        uz: 'Yölçi AI xizmatiga ulanib bölmadi. Internet aloqasini tekşirib qayta urinib köring.',
        ru: 'Не удалось подключиться к Yölçi AI. Проверьте интернет и попробуйте снова.',
        en: 'Could not connect to Yölçi AI. Check your connection and try again.',
      ),
    );
  }

  @visibleForTesting
  static AIExplanationResponse parseExplainMistakeResponse(
    Map<String, dynamic> data,
    AIExplanationRequest request,
  ) {
    final lang = normalizeLanguage(request.language);
    final isUz = lang == 'uz';
    final s = AppStrings.forCode(lang);
    String pickField(String key, String fallback) {
      final raw = data[key];
      if (raw == null) return fallback;
      final str = raw.toString();
      return isUz ? updatedCourseText(str, request.courseId) : str;
    }

    final rawTutorName = data['tutorName'];
    final tutorName = rawTutorName == null
        ? 'Yölçi AI'
        : (isUz
              ? updatedUzbekSpelling(rawTutorName.toString())
              : rawTutorName.toString());

    return AIExplanationResponse(
      tutorName: tutorName,
      title: pickField(
        'title',
        s.pick(
          uz: 'Xatoni tahlil qiliş',
          ru: 'Разбор ошибки',
          en: 'Mistake review',
        ),
      ),
      explanation: pickField(
        'explanation',
        s.pick(
          uz: 'Siz tanlagan javob (${request.selectedOption}) töğri emas.',
          ru: 'Выбранный ответ (${request.selectedOption}) неверен.',
          en: 'Your selected answer (${request.selectedOption}) is not correct.',
        ),
      ),
      remediationStep: pickField(
        'remediationStep',
        s.pick(
          uz: 'Mavzuni qadamma-qadam takrorlaş tavsiya etiladi.',
          ru: 'Рекомендуется повторить тему шаг за шагом.',
          en: 'We recommend reviewing the topic step by step.',
        ),
      ),
      suggestedAction: pickField(
        'suggestedAction',
        s.pick(
          uz: 'Keling, uşbu mavzuni qisqa maşq bilan mustahkamlaymiz.',
          ru: 'Давайте закрепим эту тему коротким упражнением.',
          en: 'Let’s reinforce this topic with a short practice exercise.',
        ),
      ),
      isDeterministicFallback: data['isDeterministicFallback'] == true,
    );
  }

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async {
    final lang = normalizeLanguage(request.language);
    final isRu = lang == 'ru';
    final s = AppStrings.forCode(lang);
    try {
      final res = await _invokeTutor({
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
        'language': lang,
      });

      if (res.status >= 400) {
        throw mapHttpStatus(
          res.status,
          isRu: isRu,
          language: request.language,
          details: res.data,
        );
      }

      final data = res.data;
      if (data != null && data is Map<String, dynamic>) {
        return parseExplainMistakeResponse(data, request);
      }

      if (!SupabaseConfig.kIncludeInMemoryBanks ||
          SupabaseConfig.hasRemoteConfiguration) {
        throw AITutorUnavailableException(
          s.pick(
            uz: 'Yölçi AI hozirça javob bera olmadi. Iltimos, qayta urinib köring.',
            ru: 'Yölçi AI пока не смог ответить. Пожалуйста, попробуйте ещё раз.',
            en: 'Yölçi AI could not respond right now. Please try again.',
          ),
        );
      }
      debugPrint(
        '[AITutor] explainMistake returned no usable payload — using deterministic fallback.',
      );
      return _requireFallbackService(
        language: request.language,
      ).explainMistake(request);
    } catch (err) {
      if (!SupabaseConfig.kIncludeInMemoryBanks ||
          SupabaseConfig.hasRemoteConfiguration) {
        throw mapError(err, isRu: isRu, language: request.language);
      }
      debugPrint(
        '[AITutor] explainMistake failed ($err) — using deterministic fallback.',
      );
      return _requireFallbackService(
        language: request.language,
      ).explainMistake(request);
    }
  }

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) async {
    final lang = normalizeLanguage(request.language);
    final isRu = lang == 'ru';
    final isUz = lang == 'uz';
    final s = AppStrings.forCode(lang);
    try {
      final res = await _invokeTutor({
        'action': 'generate_lesson',
        'courseId': request.courseId,
        'skillId': request.skillId,
        'topic': request.topic,
        'level': request.level,
        'difficulty': request.difficulty,
        'questionCount': request.questionCount ?? 5,
        'learnerScore': request.learnerScore,
        'language': lang,
      });

      if (res.status >= 400) {
        throw mapHttpStatus(
          res.status,
          isRu: isRu,
          language: lang,
          details: res.data,
        );
      }

      final data = res.data;
      if (data != null &&
          data is Map<String, dynamic> &&
          data['title'] != null) {
        final courseId = (data['courseId'] ?? request.courseId).toString();
        final normData = isUz
            ? Map<String, dynamic>.from(
                normalizeUzbekJson(data, courseId: courseId) as Map,
              )
            : data;
        return GeneratedLessonResponse(
          lessonId: normData['lessonId'] ?? 'lesson_gen_${request.skillId}',
          courseId: courseId,
          skillId: normData['skillId'] ?? request.skillId,
          topic: normData['topic'] ?? (request.topic ?? request.skillId),
          level: normData['level'] ?? (request.level ?? 'intermediate'),
          difficulty: normData['difficulty'] ?? (request.difficulty ?? 'medium'),
          title:
              normData['title'] ??
              s.pick(
                uz: 'Interaktiv dars',
                ru: 'Интерактивный урок',
                en: 'Interactive lesson',
              ),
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
        throw AITutorUnavailableException(
          s.pick(
            uz: 'Dars kontenti hozirça yuklanmadi. Internetni tekşirib qayta urinib köring.',
            ru: 'Контент урока пока не загрузился. Проверьте интернет и попробуйте снова.',
            en: 'Lesson content could not be loaded right now. Check your connection and try again.',
          ),
        );
      }
      debugPrint(
        '[AITutor] generateLesson returned no usable payload — using deterministic fallback.',
      );
      return _requireFallbackService(
        language: request.language,
      ).generateLesson(request);
    } catch (err) {
      if (!SupabaseConfig.kIncludeInMemoryBanks ||
          SupabaseConfig.hasRemoteConfiguration) {
        throw mapError(err, isRu: isRu, language: request.language);
      }
      debugPrint(
        '[AITutor] generateLesson failed ($err) — using deterministic fallback.',
      );
      return _requireFallbackService(
        language: request.language,
      ).generateLesson(request);
    }
  }

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    final lang = normalizeLanguage(request.language);
    final isRu = lang == 'ru';
    final isUz = lang == 'uz';
    final s = AppStrings.forCode(lang);
    final message = request.message.trim();
    if (message.isEmpty) {
      throw AITutorUnavailableException(
        s.pick(
          uz: 'Iltimos, savolingizni yozing.',
          ru: 'Пожалуйста, введите ваш вопрос.',
          en: 'Please enter your question.',
        ),
      );
    }

    try {
      final res = await _invokeTutor({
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
        'language': lang,
        'history': [
          for (final turn in request.history)
            {'sender': turn.sender, 'text': turn.text},
        ],
      });

      if (res.status >= 400) {
        throw mapHttpStatus(
          res.status,
          isRu: isRu,
          language: lang,
          details: res.data,
        );
      }

      final data = res.data;
      if (data is Map<String, dynamic> &&
          data['isAiGenerated'] == true &&
          data['isDeterministicFallback'] != true &&
          data['answer'] is String &&
          (data['answer'] as String).trim().isNotEmpty) {
        final rawAns = data['answer'] as String;
        final cid = request.courseId;
        final ans = isUz
            ? (cid != null && cid.isNotEmpty
                  ? updatedCourseText(rawAns, cid)
                  : updatedUzbekSpelling(rawAns))
            : rawAns;
        return AskTutorResponse(
          tutorName: isUz
              ? updatedUzbekSpelling((data['tutorName'] ?? 'Yölçi AI').toString())
              : (data['tutorName'] ?? 'Yölçi AI').toString(),
          answer: ans,
          isAiGenerated: data['isAiGenerated'] == true,
          isDeterministicFallback: data['isDeterministicFallback'] == true,
        );
      }

      throw AITutorUnavailableException(
        s.pick(
          uz: 'Yölçi AI hozirça javob bera olmadi. Iltimos, qayta urinib köring.',
          ru: 'Yölçi AI пока не смог ответить. Пожалуйста, попробуйте ещё раз.',
          en: 'Yölçi AI could not respond right now. Please try again.',
        ),
      );
    } on AITutorUnavailableException {
      rethrow;
    } catch (err) {
      debugPrint('[AITutor] askTutor failed: $err');
      throw mapError(err, isRu: isRu, language: request.language);
    }
  }
}
