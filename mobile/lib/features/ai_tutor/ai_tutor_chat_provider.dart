import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../app/providers.dart';
import '../../core/storage/local_storage_service.dart';
import '../../domain/services/i_ai_tutor_service.dart';

typedef AITutorChatScope = ({String userId, String courseId});

const String _aiTutorChatPrefix = 'bilimyol.ai_tutor_chat.';
const String _aiTutorChatIndexKey = 'bilimyol.ai_tutor_chat_index';

class AITutorChatMessage {
  final String id;
  final bool isAI;
  final String text;
  final String time;
  final bool isError;

  const AITutorChatMessage({
    required this.id,
    required this.isAI,
    required this.text,
    required this.time,
    this.isError = false,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'isAI': isAI,
    'text': text,
    'time': time,
    'isError': isError,
  };

  factory AITutorChatMessage.fromJson(Map<String, dynamic> json) {
    return AITutorChatMessage(
      id: (json['id'] as String?) ?? '',
      isAI: json['isAI'] == true,
      text: (json['text'] as String?) ?? '',
      time: (json['time'] as String?) ?? '',
      isError: json['isError'] == true,
    );
  }
}

class AITutorChatState {
  final List<AITutorChatMessage> messages;
  final List<({String sender, String text})> history;
  final Set<String> helpfulMessageIds;
  final bool? serviceOnline;
  final String? lastProvider;
  final String? lastModel;
  final bool lastIsFallback;
  final int? lastLatencyMs;
  final int msgSequence;
  final String? lastFailedPrompt;

  const AITutorChatState({
    this.messages = const [],
    this.history = const [],
    this.helpfulMessageIds = const {},
    this.serviceOnline,
    this.lastProvider,
    this.lastModel,
    this.lastIsFallback = false,
    this.lastLatencyMs,
    this.msgSequence = 1,
    this.lastFailedPrompt,
  });

  AITutorChatState copyWith({
    List<AITutorChatMessage>? messages,
    List<({String sender, String text})>? history,
    Set<String>? helpfulMessageIds,
    bool? serviceOnline,
    bool clearServiceOnline = false,
    String? lastProvider,
    String? lastModel,
    bool? lastIsFallback,
    int? lastLatencyMs,
    bool clearLastLatencyMs = false,
    int? msgSequence,
    String? lastFailedPrompt,
    bool clearLastFailedPrompt = false,
  }) {
    return AITutorChatState(
      messages: messages ?? this.messages,
      history: history ?? this.history,
      helpfulMessageIds: helpfulMessageIds ?? this.helpfulMessageIds,
      serviceOnline: clearServiceOnline
          ? null
          : (serviceOnline ?? this.serviceOnline),
      lastProvider: lastProvider ?? this.lastProvider,
      lastModel: lastModel ?? this.lastModel,
      lastIsFallback: lastIsFallback ?? this.lastIsFallback,
      lastLatencyMs: clearLastLatencyMs
          ? null
          : (lastLatencyMs ?? this.lastLatencyMs),
      msgSequence: msgSequence ?? this.msgSequence,
      lastFailedPrompt: clearLastFailedPrompt
          ? null
          : (lastFailedPrompt ?? this.lastFailedPrompt),
    );
  }

  Map<String, dynamic> toPersistedJson() {
    final nonErrorMessages = messages.where((m) => !m.isError).toList();
    return {
      'messages': [for (final m in nonErrorMessages) m.toJson()],
      'history': [
        for (final h in history) {'sender': h.sender, 'text': h.text},
      ],
      'helpfulMessageIds': helpfulMessageIds.toList(growable: false),
      if (serviceOnline != null) 'serviceOnline': serviceOnline,
      if (lastProvider != null) 'lastProvider': lastProvider,
      if (lastModel != null) 'lastModel': lastModel,
      'lastIsFallback': lastIsFallback,
      if (lastLatencyMs != null) 'lastLatencyMs': lastLatencyMs,
      'msgSequence': msgSequence,
    };
  }

  static AITutorChatState? fromPersistedJson(Map<String, dynamic> raw) {
    try {
      final rawMsgs = raw['messages'];
      final messages = rawMsgs is List
          ? rawMsgs
                .whereType<Map<Object?, Object?>>()
                .map(
                  (m) =>
                      AITutorChatMessage.fromJson(Map<String, dynamic>.from(m)),
                )
                .where((m) => m.id.isNotEmpty && !m.isError)
                .toList(growable: false)
          : const <AITutorChatMessage>[];
      final rawHistory = raw['history'];
      final history = rawHistory is List
          ? rawHistory
                .whereType<Map<Object?, Object?>>()
                .map(
                  (h) => (
                    sender: (h['sender'] as String?) ?? 'user',
                    text: (h['text'] as String?) ?? '',
                  ),
                )
                .where((h) => h.text.isNotEmpty)
                .toList(growable: false)
          : const <({String sender, String text})>[];
      final rawHelpful = raw['helpfulMessageIds'];
      final helpful = rawHelpful is List
          ? rawHelpful.whereType<String>().toSet()
          : const <String>{};
      return AITutorChatState(
        messages: messages,
        history: history.length > 6
            ? history.sublist(history.length - 6)
            : history,
        helpfulMessageIds: helpful,
        serviceOnline: raw['serviceOnline'] is bool
            ? raw['serviceOnline'] as bool
            : null,
        lastProvider: raw['lastProvider'] as String?,
        lastModel: raw['lastModel'] as String?,
        lastIsFallback: raw['lastIsFallback'] == true,
        lastLatencyMs: (raw['lastLatencyMs'] as num?)?.toInt(),
        msgSequence: (raw['msgSequence'] as num?)?.toInt() ??
            (messages.length + 1),
      );
    } catch (_) {
      return null;
    }
  }
}

String aiTutorChatStorageKey(String userId, String courseId) =>
    '$_aiTutorChatPrefix${jsonEncode([userId, courseId])}';

Future<void> clearPersistedAITutorChats(
  LocalStorageService storage, {
  String? userId,
}) async {
  final rawIndex = await storage.getString(_aiTutorChatIndexKey);
  final indexedKeys = <String>[];
  if (rawIndex != null && rawIndex.isNotEmpty) {
    try {
      final decoded = jsonDecode(rawIndex);
      if (decoded is List) {
        indexedKeys.addAll(decoded.whereType<String>());
      }
    } catch (_) {}
  }

  bool matchesTarget(String key) {
    if (!key.startsWith(_aiTutorChatPrefix)) return false;
    if (userId == null) return true;
    final prefix = '$_aiTutorChatPrefix${jsonEncode([userId, '']).split('""')[0]}';
    return key.startsWith(prefix);
  }

  final remainingKeys = <String>[];
  for (final key in indexedKeys) {
    if (matchesTarget(key)) {
      await storage.remove(key);
    } else {
      remainingKeys.add(key);
    }
  }
  if (remainingKeys.isEmpty) {
    await storage.remove(_aiTutorChatIndexKey);
  } else {
    await storage.setString(_aiTutorChatIndexKey, jsonEncode(remainingKeys));
  }

  try {
    final prefs = await SharedPreferences.getInstance();
    final extraKeys = prefs.getKeys().where(matchesTarget).toList();
    for (final k in extraKeys) {
      await prefs.remove(k);
    }
  } catch (_) {}
}

class AITutorChatNotifier extends StateNotifier<AITutorChatState> {
  final LocalStorageService _storage;
  final AITutorChatScope scope;
  Future<void> _writeChain = Future<void>.value();
  bool _hydrated = false;

  AITutorChatNotifier(this._storage, this.scope)
      : super(const AITutorChatState()) {
    unawaited(_hydrate());
  }

  String get _storageKey =>
      aiTutorChatStorageKey(scope.userId, scope.courseId);

  Future<void> _hydrate() async {
    if (_hydrated) return;
    _hydrated = true;
    final raw = await _storage.getString(_storageKey);
    if (!mounted || raw == null || raw.trim().isEmpty) return;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is! Map) return;
      final restored = AITutorChatState.fromPersistedJson(
        Map<String, dynamic>.from(decoded),
      );
      if (restored == null) return;
      if (state.messages.isEmpty) {
        state = restored;
      } else {
        final existingIds = state.messages.map((m) => m.id).toSet();
        final mergedMessages = [
          for (final m in restored.messages)
            if (!existingIds.contains(m.id)) m,
          ...state.messages,
        ];
        final mergedHistory = [
          ...restored.history,
          ...state.history,
        ];
        final trimmedHistory = mergedHistory.length > 6
            ? mergedHistory.sublist(mergedHistory.length - 6)
            : mergedHistory;
        state = state.copyWith(
          messages: mergedMessages,
          history: trimmedHistory,
          helpfulMessageIds: {
            ...restored.helpfulMessageIds,
            ...state.helpfulMessageIds,
          },
          msgSequence: state.msgSequence > restored.msgSequence
              ? state.msgSequence
              : restored.msgSequence,
        );
      }
    } catch (_) {}
  }

  void addUserMessage({
    required String text,
    required String time,
    bool replaceFailedTurn = false,
  }) {
    final nextMessages = List<AITutorChatMessage>.from(state.messages);
    if (replaceFailedTurn && nextMessages.length >= 2) {
      nextMessages.removeRange(nextMessages.length - 2, nextMessages.length);
    }
    final nextSeq = state.msgSequence + 1;
    nextMessages.add(
      AITutorChatMessage(
        id: 'msg_${state.msgSequence}',
        isAI: false,
        text: text,
        time: time,
      ),
    );
    state = state.copyWith(
      messages: nextMessages,
      msgSequence: nextSeq,
      clearLastFailedPrompt: true,
    );
    _schedulePersist();
  }

  String addAiMessage({
    required AskTutorResponse response,
    required String time,
    required String userPromptForHistory,
  }) {
    final aiMsgId = 'msg_${state.msgSequence}';
    final nextMessages = List<AITutorChatMessage>.from(state.messages)
      ..add(
        AITutorChatMessage(
          id: aiMsgId,
          isAI: true,
          text: response.answer,
          time: time,
        ),
      );
    final nextHistory = List<({String sender, String text})>.from(state.history)
      ..add((sender: 'user', text: _trimHistoryText(userPromptForHistory)))
      ..add((sender: 'ai', text: _trimHistoryText(response.answer)));
    if (nextHistory.length > 6) {
      nextHistory.removeRange(0, nextHistory.length - 6);
    }
    state = state.copyWith(
      messages: nextMessages,
      history: nextHistory,
      msgSequence: state.msgSequence + 1,
      serviceOnline:
          response.isAiGenerated && !response.isDeterministicFallback,
      lastProvider: response.provider,
      lastModel: response.model,
      lastIsFallback: response.isFallback || response.isDeterministicFallback,
      lastLatencyMs: response.latencyMs,
      clearLastLatencyMs: response.latencyMs == null,
      clearLastFailedPrompt: true,
    );
    _schedulePersist();
    return aiMsgId;
  }

  void addErrorMessage({
    required String text,
    required String time,
    required String failedPrompt,
  }) {
    final nextMessages = List<AITutorChatMessage>.from(state.messages)
      ..add(
        AITutorChatMessage(
          id: 'msg_${state.msgSequence}',
          isAI: true,
          text: text,
          time: time,
          isError: true,
        ),
      );
    state = state.copyWith(
      messages: nextMessages,
      msgSequence: state.msgSequence + 1,
      serviceOnline: false,
      lastFailedPrompt: failedPrompt,
    );
  }

  void toggleHelpful(String msgId) {
    final next = Set<String>.from(state.helpfulMessageIds);
    if (!next.add(msgId)) {
      next.remove(msgId);
    }
    state = state.copyWith(helpfulMessageIds: next);
    _schedulePersist();
  }

  static String _trimHistoryText(String value) =>
      value.length > 800 ? value.substring(0, 800) : value;

  void _schedulePersist() {
    final key = _storageKey;
    final payload = jsonEncode(state.toPersistedJson());
    _writeChain = _writeChain
        .catchError((Object _) {})
        .then((_) async {
          await _storage.setString(key, payload);
          final rawIndex = await _storage.getString(_aiTutorChatIndexKey);
          final keys = <String>{};
          if (rawIndex != null && rawIndex.isNotEmpty) {
            try {
              final decoded = jsonDecode(rawIndex);
              if (decoded is List) {
                keys.addAll(decoded.whereType<String>());
              }
            } catch (_) {}
          }
          if (keys.add(key)) {
            await _storage.setString(
              _aiTutorChatIndexKey,
              jsonEncode(keys.toList(growable: false)),
            );
          }
        });
  }
}

final aiTutorChatHistoryProvider = StateNotifierProvider.family<
  AITutorChatNotifier,
  AITutorChatState,
  AITutorChatScope
>((ref, scope) {
  ref.watch(authSessionUserIdProvider);
  final storage = ref.watch(localStorageServiceProvider);
  return AITutorChatNotifier(storage, scope);
});
