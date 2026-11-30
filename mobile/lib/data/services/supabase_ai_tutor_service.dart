import 'dart:async';
import 'dart:io' show SocketException;

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http show ClientException;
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

typedef TutorInvokeFunction =
    Future<FunctionResponse> Function(
      String functionName, {
      Map<String, dynamic>? body,
      Map<String, String>? headers,
    });

class SupabaseAITutorService implements IAITutorService {
  static const Duration defaultRequestTimeout = Duration(milliseconds: 25000);

  final DemoAITutorService _fallbackService = DemoAITutorService();
  final TutorInvokeFunction? _invokeFunction;
  final Duration _requestTimeout;

  SupabaseAITutorService({
    this._invokeFunction,
    this._requestTimeout = defaultRequestTimeout,
  });

  static String _nonEmptyString(Object? value, String fallback) {
    if (value is String && value.trim().isNotEmpty) {
      return value;
    }
    return fallback;
  }

  static int? _extractRetryAfterSeconds(dynamic details) {
    if (details is Map) {
      final raw =
          details['retryAfterSeconds'] ?? details['retry_after_seconds'];
      if (raw is num && raw > 0) return raw.ceil();
      if (raw is String) {
        final parsed = int.tryParse(raw.trim());
        if (parsed != null && parsed > 0) return parsed;
      }
    }
    return null;
  }

  static String? _extractLocalizedServerDetail(
    dynamic details, {
    required bool isRu,
  }) {
    if (details is! Map) return null;
    final raw = details['error'] ?? details['message'];
    if (raw is! String) return null;
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return null;
    final hasCyrillic = RegExp(r'[а-яА-ЯёЁ]').hasMatch(trimmed);
    if (isRu) {
      return hasCyrillic ? trimmed : null;
    }
    final lower = trimmed.toLowerCase();
    const genericEnglish = {
      'forbidden',
      'access denied',
      'unauthorized',
      'rate limited',
      'too many requests',
      'service unavailable',
      'bad request',
      'internal server error',
    };
    if (genericEnglish.contains(lower) || hasCyrillic) return null;
    return trimmed;
  }

  static AITutorUnavailableException _mapErrorToException(
    Object err, {
    required bool isRu,
  }) {
    if (err is AITutorUnavailableException) return err;

    if (err is TimeoutException) {
      return AITutorUnavailableException(
        isRu
            ? 'Yo‘lchi AI не успел ответить вовремя (25 с). Пожалуйста, попробуйте ещё раз.'
            : 'Yo‘lchi AI javobi kutilgan vaqtdan oshdi (25 soniya). Iltimos, qayta urinib ko‘ring.',
      );
    }

    if (err is FunctionException) {
      if (err is FunctionsFetchException || err.status == 0) {
        return AITutorUnavailableException(
          isRu
              ? 'Не удалось подключиться к Yo‘lchi AI. Проверьте интернет и попробуйте снова.'
              : 'Yo‘lchi AI xizmatiga ulanib bo‘lmadi. Internetni tekshirib qayta urinib ko‘ring.',
        );
      }

      final status = err.status;
      switch (status) {
        case 401:
          return AITutorUnavailableException(
            isRu
                ? 'Срок действия сессии истёк. Пожалуйста, войдите в систему снова (401).'
                : 'Sessiya muddati tugagan yoki tizimga kirilmagan. Qayta tizimga kiring (401).',
          );
        case 403:
          final detail = _extractLocalizedServerDetail(
            err.details,
            isRu: isRu,
          );
          return AITutorUnavailableException(
            detail ??
                (isRu
                    ? 'Доступ к этому действию AI ограничен (403).'
                    : 'Ushbu AI amaliga ruxsat berilmadi (403).'),
          );
        case 429:
          final retryAfter = _extractRetryAfterSeconds(err.details);
          if (retryAfter != null) {
            return AITutorUnavailableException(
              isRu
                  ? 'Превышен лимит запросов к Yo‘lchi AI. Повторите попытку через $retryAfter с (429).'
                  : 'Yo‘lchi AI so‘rovlar limiti tugadi. $retryAfter soniyadan keyin qayta urinib ko‘ring (429).',
            );
          }
          return AITutorUnavailableException(
            isRu
                ? 'Превышен лимит запросов к Yo‘lchi AI. Пожалуйста, попробуйте немного позже (429).'
                : 'Yo‘lchi AI so‘rovlar limiti tugadi. Iltimos, birozdan keyin qayta urinib ko‘ring (429).',
          );
        case 503:
          return AITutorUnavailableException(
            isRu
                ? 'Сервис Yo‘lchi AI временно недоступен. Попробуйте позже (503).'
                : 'Yo‘lchi AI xizmati vaqtincha mavjud emas. Birozdan so‘ng qayta urinib ko‘ring (503).',
          );
        case 400:
        case 422:
          return AITutorUnavailableException(
            isRu
                ? 'Некорректный запрос к Yo‘lchi AI. Проверьте данные и повторите попытку ($status).'
                : 'Yo‘lchi AI so‘rovi noto‘g‘ri tuzilgan. Ma’lumotlarni tekshirib qayta urinib ko‘ring ($status).',
          );
        default:
          return AITutorUnavailableException(
            isRu
                ? 'Ошибка сервера Yo‘lchi AI (код $status). Пожалуйста, попробуйте позже.'
                : 'Yo‘lchi AI server xatosi yuz berdi (kod $status). Iltimos, qayta urinib ko‘ring.',
          );
      }
    }

    if (err is SocketException || err is http.ClientException) {
      return AITutorUnavailableException(
        isRu
            ? 'Не удалось подключиться к Yo‘lchi AI. Проверьте интернет и попробуйте снова.'
            : 'Yo‘lchi AI xizmatiga ulanib bo‘lmadi. Internetni tekshirib qayta urinib ko‘ring.',
      );
    }

    return AITutorUnavailableException(
      isRu
          ? 'Yo‘lchi AI сейчас не смог обработать запрос. Пожалуйста, попробуйте ещё раз.'
          : 'Yo‘lchi AI hozircha so‘rovni bajara olmadi. Iltimos, qayta urinib ko‘ring.',
    );
  }

  Future<FunctionResponse> _invokeTutor({
    required String language,
    required Map<String, dynamic> body,
  }) {
    final headers = <String, String>{'X-Tutor-Language': language};
    final invoker = _invokeFunction;
    if (invoker != null) {
      return invoker(
        'yolchi-tutor',
        body: body,
        headers: headers,
      ).timeout(_requestTimeout);
    }

    final client = Supabase.instance.client;
    final token = client.auth.currentSession?.accessToken;
    if (token != null) {
      headers['Authorization'] = 'Bearer $token';
    }
    return client.functions
        .invoke('yolchi-tutor', headers: headers, body: body)
        .timeout(_requestTimeout);
  }

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async {
    final isRu = request.language == 'ru';
    final lang = isRu ? 'ru' : 'uz';
    try {
      final res = await _invokeTutor(
        language: lang,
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
          'language': lang,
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
          tutorName: _nonEmptyString(data['tutorName'], 'Yo‘lchi AI'),
          title: _nonEmptyString(
            data['title'],
            isRu ? 'Разбор ошибки' : 'Xatoni tahlil qilish',
          ),
          explanation: _nonEmptyString(
            data['explanation'],
            isRu
                ? 'Выбранный вами ответ (${request.selectedOption}) неверный.'
                : 'Siz tanlagan javob (${request.selectedOption}) to‘g‘ri emas.',
          ),
          remediationStep: _nonEmptyString(
            data['remediationStep'],
            isRu
                ? 'Рекомендуется повторить тему шаг за шагом.'
                : 'Mavzuni qadamma-qadam takrorlash tavsiya etiladi.',
          ),
          suggestedAction: _nonEmptyString(
            data['suggestedAction'],
            isRu
                ? 'Давайте закрепим эту тему с помощью короткого упражнения.'
                : 'Keling, ushbu mavzuni qisqa mashq bilan mustahkamlaymiz.',
          ),
          isDeterministicFallback: isDeterministic,
          isFallback: isFallback,
          provider: provider,
          model: model,
          status: (data['status'] as num?)?.toInt(),
          latencyMs: (data['latencyMs'] as num?)?.toInt(),
          errorCategory: data['errorCategory'] as String?,
        );
      }

      if (!SupabaseConfig.isDemoModeActive || _invokeFunction != null) {
        throw AITutorUnavailableException(
          isRu
              ? 'Yo‘lchi AI пока не смог ответить. Пожалуйста, попробуйте ещё раз.'
              : 'Yo‘lchi AI hozircha javob bera olmadi. Iltimos, qayta urinib ko‘ring.',
        );
      }
      debugPrint(
        '[AITutor] explainMistake returned no usable payload — using deterministic fallback.',
      );
      return _fallbackService.explainMistake(request);
    } catch (err) {
      final hasHttpServerStatus = err is FunctionException && err.status != 0;
      if (!SupabaseConfig.isDemoModeActive ||
          _invokeFunction != null ||
          hasHttpServerStatus) {
        throw _mapErrorToException(err, isRu: isRu);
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
    final isRu = request.language == 'ru';
    final lang = isRu ? 'ru' : 'uz';
    try {
      final res = await _invokeTutor(
        language: lang,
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
          'language': lang,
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
          lessonId: _nonEmptyString(
            data['lessonId'],
            'lesson_gen_${request.skillId}',
          ),
          courseId: _nonEmptyString(data['courseId'], request.courseId),
          skillId: _nonEmptyString(data['skillId'], request.skillId),
          topic: _nonEmptyString(
            data['topic'],
            request.topic ?? request.skillId,
          ),
          level: _nonEmptyString(
            data['level'],
            request.level ?? 'intermediate',
          ),
          difficulty: _nonEmptyString(
            data['difficulty'],
            request.difficulty ?? 'medium',
          ),
          title: _nonEmptyString(
            data['title'],
            isRu ? 'Интерактивный урок' : 'Interaktiv dars',
          ),
          summary: (data['summary'] as String?) ?? '',
          objective: (data['objective'] as String?) ?? '',
          estimatedMinutes: (data['estimatedMinutes'] as num?)?.toInt() ?? 15,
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

      if (!SupabaseConfig.isDemoModeActive || _invokeFunction != null) {
        throw AITutorUnavailableException(
          isRu
              ? 'Учебный материал пока не загрузился. Пожалуйста, попробуйте ещё раз.'
              : 'Dars kontenti hozircha yuklanmadi. Iltimos, qayta urinib ko‘ring.',
        );
      }
      debugPrint(
        '[AITutor] generateLesson returned no usable payload — using deterministic fallback.',
      );
      return _fallbackService.generateLesson(request);
    } catch (err) {
      final hasHttpServerStatus = err is FunctionException && err.status != 0;
      if (!SupabaseConfig.isDemoModeActive ||
          _invokeFunction != null ||
          hasHttpServerStatus) {
        throw _mapErrorToException(err, isRu: isRu);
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
    final lang = isRu ? 'ru' : 'uz';
    final message = request.message.trim();
    if (message.isEmpty) {
      throw AITutorUnavailableException(
        isRu ? 'Пожалуйста, введите ваш вопрос.' : 'Iltimos, savolingizni yozing.',
      );
    }

    try {
      final res = await _invokeTutor(
        language: lang,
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
          'language': lang,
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
          tutorName: _nonEmptyString(data['tutorName'], 'Yo‘lchi AI'),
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
      throw _mapErrorToException(err, isRu: isRu);
    }
  }
}
