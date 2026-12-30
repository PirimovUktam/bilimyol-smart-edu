import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/config/supabase_config.dart';
import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/learning_path_node.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/lesson_media.dart';
import '../../domain/personalization/learning_start.dart';
import '../../domain/entities/question.dart';
import '../../domain/repositories/i_lesson_repository.dart';
import 'in_memory_lesson_repository.dart';

/// Reads only learner-safe lesson views when the remote backend is configured.
class SupabaseLessonRepository implements ILessonRepository {
  SupabaseLessonRepository({SupabaseClient? client}) : _clientOverride = client;

  final SupabaseClient? _clientOverride;
  InMemoryLessonRepository? _fallback;

  InMemoryLessonRepository _requireFallback() {
    if (!SupabaseConfig.kIncludeInMemoryBanks) {
      throw StateError('Supabase işga tuşmadi. Qayta urinib köring.');
    }
    return _fallback ??= InMemoryLessonRepository();
  }

  SupabaseClient _requireClient() {
    final client = _clientOverride ?? SupabaseConfig.client;
    if (client == null) {
      throw StateError('Supabase işga tuşmadi. Qayta urinib köring.');
    }
    return client;
  }

  Future<void> _requireAuthenticated(SupabaseClient client) async {
    if (client.auth.currentUser == null) {
      throw StateError('Autentifikatsiyadan ötilmagan.');
    }
  }

  static String _string(Object? value, [String fallback = '']) =>
      value is String ? value : fallback;

  static Object? _firstNonEmpty(
    Object? first, [
    Object? second,
    Object? third,
  ]) {
    for (final value in [first, second, third]) {
      if (value != null && value.toString().trim().isNotEmpty) {
        return value;
      }
    }
    return null;
  }

  static List<String> _strings(Object? value) {
    if (value is! List) return const [];
    return value.whereType<String>().toList(growable: false);
  }

  static QuestionDifficulty _difficulty(Object? raw) {
    switch (raw?.toString().trim().toLowerCase()) {
      case 'easy':
      case 'oson':
        return QuestionDifficulty.easy;
      case 'hard':
      case 'qiyin':
        return QuestionDifficulty.hard;
      default:
        return QuestionDifficulty.medium;
    }
  }

  static QuestionMode _questionMode(Object? raw) {
    final normalized = raw?.toString().trim().toLowerCase().replaceAll('_', '');
    switch (normalized) {
      case 'textinput':
        return QuestionMode.textInput;
      case 'fillblank':
        return QuestionMode.fillBlank;
      case 'wordmatch':
        return QuestionMode.wordMatch;
      case 'sentenceorder':
        return QuestionMode.sentenceOrder;
      case 'errorcorrection':
        return QuestionMode.errorCorrection;
      case 'conversationcompletion':
        return QuestionMode.conversationCompletion;
      case 'speakingprompt':
        return QuestionMode.speakingPrompt;
      case 'writingprompt':
        return QuestionMode.writingPrompt;
      case 'multiplechoice':
      default:
        return QuestionMode.multipleChoice;
    }
  }

  static List<WordMatchPair> _matchPairs(Object? raw) {
    if (raw is! List) return const [];
    return raw
        .whereType<Map>()
        .map((item) => WordMatchPair.fromJson(Map<String, dynamic>.from(item)))
        .where(
          (p) => p.id.isNotEmpty && p.left.isNotEmpty && p.right.isNotEmpty,
        )
        .toList(growable: false);
  }

  static List<RubricCriterion> _rubricCriteria(Object? raw) {
    if (raw is! List) return const [];
    return raw
        .whereType<Map>()
        .map(
          (item) => RubricCriterion.fromJson(Map<String, dynamic>.from(item)),
        )
        .where((c) => c.id.isNotEmpty && c.labelUz.isNotEmpty)
        .toList(growable: false);
  }

  static Map<String, LocalizedFeedback> _mistakeFeedbackByOption(Object? raw) {
    if (raw is! Map) return const {};
    final map = <String, LocalizedFeedback>{};
    for (final entry in raw.entries) {
      if (entry.value is Map) {
        map[entry.key.toString()] = LocalizedFeedback.fromJson(
          Map<String, dynamic>.from(entry.value as Map),
        );
      }
    }
    return map;
  }

  static Question _question(
    Map<String, dynamic> raw, {
    required String courseId,
    required String skillId,
  }) {
    final mode = _questionMode(
      _firstNonEmpty(raw['mode'], raw['questionType'], raw['question_type']),
    );
    return Question(
      id: _string(raw['id']),
      courseId: courseId,
      skillId: skillId,
      skillDomain:
          raw['skillDomain'] as String? ?? raw['skill_domain'] as String?,
      cefrLevel: raw['cefrLevel'] as String? ?? raw['cefr_level'] as String?,
      physicsTier:
          raw['physicsTier'] as String? ??
          raw['physics_tier'] as String? ??
          raw['tier'] as String?,
      topic: raw['topic'] as String?,
      evaluationMode:
          (raw['evaluationMode'] as String? ??
              raw['evaluation_mode'] as String?) ??
          ((mode == QuestionMode.speakingPrompt ||
                  mode == QuestionMode.writingPrompt)
              ? 'self_assessed'
              : 'deterministic'),
      text: updatedCourseText(_string(raw['text']), courseId),
      textRu: raw['textRu'] as String? ?? raw['text_ru'] as String?,
      contextSnippet:
          raw['context_snippet'] as String? ?? raw['contextSnippet'] as String?,
      mode: mode,
      options: _strings(raw['options'])
          .map((text) => updatedCourseText(text, courseId))
          .toList(growable: false),
      optionsRu: _strings(raw['options_ru'] ?? raw['optionsRu']),
      // Safe views intentionally omit all answer-key fields.
      correctIndex: -1,
      acceptedAnswers: _strings(
        raw['accepted_answers'] ?? raw['acceptedAnswers'],
      ),
      blankTemplate:
          raw['blankTemplate'] as String? ?? raw['blank_template'] as String?,
      sentenceWithError:
          raw['sentenceWithError'] as String? ??
          raw['sentence_with_error'] as String?,
      dialogueContext: _strings(
        raw['dialogueContext'] ?? raw['dialogue_context'],
      ),
      matchPairs: _matchPairs(raw['matchPairs'] ?? raw['match_pairs']),
      orderedTokens: _strings(raw['orderedTokens'] ?? raw['ordered_tokens']),
      sampleResponse:
          raw['sampleResponse'] as String? ?? raw['sample_response'] as String?,
      minWords: ((raw['minWords'] ?? raw['min_words']) as num?)?.toInt(),
      points: (raw['points'] as num?)?.toDouble(),
      rubricCriteria: _rubricCriteria(
        raw['rubricCriteria'] ?? raw['rubric_criteria'],
      ),
      selfAssessmentNoticeUz:
          raw['selfAssessmentNoticeUz'] as String? ??
          raw['self_assessment_notice_uz'] as String?,
      selfAssessmentNoticeRu:
          raw['selfAssessmentNoticeRu'] as String? ??
          raw['self_assessment_notice_ru'] as String?,
      mistakeFeedbackByOption: _mistakeFeedbackByOption(
        raw['mistakeFeedbackByOption'] ?? raw['mistake_feedback_by_option'],
      ),
      media: LessonMedia.tryParse(raw['media']),
      difficulty: _difficulty(raw['difficulty']),
      explanation: updatedCourseText(_string(raw['explanation']), courseId),
      explanationRu:
          raw['explanation_ru'] as String? ?? raw['explanationRu'] as String?,
      wrongFeedback:
          raw['wrong_feedback'] as String? ?? raw['wrongFeedback'] as String?,
      wrongFeedbackRu:
          raw['wrong_feedback_ru'] as String? ??
          raw['wrongFeedbackRu'] as String?,
      formulaLatex:
          raw['formula_latex'] as String? ?? raw['formulaLatex'] as String?,
      audioSimText:
          raw['audio_sim_text'] as String? ?? raw['audioSimText'] as String?,
      audioSimSpeaker:
          raw['audio_sim_speaker'] as String? ??
          raw['audioSimSpeaker'] as String?,
    );
  }

  static LessonStepType _stepType(Object? raw) {
    final value = raw?.toString().replaceAll('_', '').toLowerCase();
    switch (value) {
      case 'formula':
        return LessonStepType.formula;
      case 'visualexample':
        return LessonStepType.visualExample;
      case 'audiosimulation':
        return LessonStepType.audioSimulation;
      case 'flashcard':
        return LessonStepType.flashcard;
      case 'interactivequestion':
        return LessonStepType.interactiveQuestion;
      case 'concept':
      default:
        return LessonStepType.concept;
    }
  }

  static LessonFormulaData? _formula(Object? value) {
    if (value is! Map) return null;
    final raw = Map<String, dynamic>.from(value);
    final variables = raw['variables'];
    return LessonFormulaData(
      latex: _string(raw['latex'] ?? raw['formula']),
      description: _string(raw['description']),
      variables: variables is List
          ? variables
                .whereType<Map>()
                .map(
                  (item) => Map<String, String>.from(
                    item.map(
                      (key, value) =>
                          MapEntry(key.toString(), value.toString()),
                    ),
                  ),
                )
                .toList(growable: false)
          : const [],
    );
  }

  static LessonVisualModelData? _visual(Object? value) {
    if (value is! Map) return null;
    final raw = Map<String, dynamic>.from(value);
    final points = raw['points'];
    return LessonVisualModelData(
      type: _string(raw['type']),
      functionExpr:
          raw['functionExpr'] as String? ?? raw['function_expr'] as String?,
      points: points is List
          ? points
                .whereType<Map>()
                .map((point) => Map<String, dynamic>.from(point))
                .toList(growable: false)
          : null,
      audioTranscript:
          raw['audioTranscript'] as String? ??
          raw['audio_transcript'] as String?,
      speakerName:
          raw['speakerName'] as String? ?? raw['speaker_name'] as String?,
    );
  }

  static ComputerLessonVisual? _computerVisual(Object? value) {
    if (value is! Map) return null;
    final raw = Map<String, dynamic>.from(value);
    final labels = _strings(raw['labels']);
    if (labels.isEmpty) return null;
    return ComputerLessonVisual(
      kind: _string(raw['kind']),
      title: updatedCourseText(
        _string(raw['title']),
        'course_computer_literacy_01',
      ),
      labels: labels,
      caption: updatedCourseText(
        _string(raw['caption']),
        'course_computer_literacy_01',
      ),
    );
  }

  static ComputerLessonActivity? _computerActivity(Object? value) {
    if (value is! Map) return null;
    final raw = Map<String, dynamic>.from(value);
    final kind = _string(raw['kind']);
    final goal = _string(raw['goal']);
    final task = _string(raw['task']);
    final instructions = _strings(raw['instructions']);
    if (kind.isEmpty || goal.isEmpty || task.isEmpty || instructions.isEmpty) {
      return null;
    }
    return ComputerLessonActivity(
      kind: kind,
      goal: updatedCourseText(goal, 'course_computer_literacy_01'),
      instructions: instructions,
      task: updatedCourseText(task, 'course_computer_literacy_01'),
    );
  }

  static PhysicsLessonVisual? _physicsVisual(Object? value) {
    if (value is! Map) return null;
    final raw = Map<String, dynamic>.from(value);
    final kind = _string(raw['kind']);
    final simKind = _string(raw['simKind'] ?? raw['sim_kind']);
    final title = _string(raw['title']);
    if (kind.isEmpty || simKind.isEmpty || title.isEmpty) return null;
    final calloutsRaw = raw['callouts'];
    final callouts = calloutsRaw is List
        ? calloutsRaw
              .whereType<Map>()
              .map((item) {
                final m = Map<String, dynamic>.from(item);
                return PhysicsLessonCallout(
                  symbol: _string(m['symbol']),
                  label: _string(m['label']),
                  valueHint:
                      m['valueHint'] as String? ?? m['value_hint'] as String?,
                );
              })
              .toList(growable: false)
        : const <PhysicsLessonCallout>[];
    return PhysicsLessonVisual(
      kind: kind,
      simKind: simKind,
      title: title,
      caption: _string(raw['caption']),
      altText: _string(raw['altText'] ?? raw['alt_text']),
      callouts: callouts,
    );
  }

  static PhysicsLessonLab? _physicsLab(Object? value) {
    if (value is! Map) return null;
    final raw = Map<String, dynamic>.from(value);
    final simKind = _string(raw['simKind'] ?? raw['sim_kind']);
    final title = _string(raw['title']);
    final goal = _string(raw['goal']);
    if (simKind.isEmpty || title.isEmpty || goal.isEmpty) return null;
    return PhysicsLessonLab(
      simKind: simKind,
      title: title,
      goal: goal,
      formulaLatex: _string(raw['formulaLatex'] ?? raw['formula_latex']),
      predictionPrompt: _string(
        raw['predictionPrompt'] ?? raw['prediction_prompt'],
      ),
      predictionOptions: _strings(
        raw['predictionOptions'] ?? raw['prediction_options'],
      ),
      correctPredictionIndex:
          (raw['correctPredictionIndex'] as num?)?.toInt() ??
          (raw['correct_prediction_index'] as num?)?.toInt() ??
          0,
      predictionExplanation: _string(
        raw['predictionExplanation'] ?? raw['prediction_explanation'],
      ),
      instructions: _strings(raw['instructions']),
      conclusion: _string(raw['conclusion']),
      safetyLevel: _string(
        raw['safetyLevel'] ?? raw['safety_level'],
        'safe_home',
      ),
      safetyNote: _string(raw['safetyNote'] ?? raw['safety_note']),
    );
  }

  static List<LessonFlashcard>? _flashcards(
    Object? value, {
    String? courseId,
  }) {
    if (value is! List) return null;
    final items = value
        .whereType<Map>()
        .map((item) {
          final raw = Map<String, dynamic>.from(item);
          return LessonFlashcard(
            id: _string(raw['id']),
            front: _string(raw['front']),
            backUz: updatedCourseText(
              _string(raw['backUz'] ?? raw['back_uz']),
              courseId ?? '',
            ),
            backRu: _string(raw['backRu'] ?? raw['back_ru']),
            partOfSpeech:
                raw['partOfSpeech'] as String? ??
                raw['part_of_speech'] as String?,
            ipa: raw['ipa'] as String?,
            ipaAmE: raw['ipaAmE'] as String? ?? raw['ipa_am_e'] as String?,
            cefrLevel:
                raw['cefrLevel'] as String? ?? raw['cefr_level'] as String?,
            example: _string(raw['example']),
            exampleUz: updatedCourseText(
              _string(raw['exampleUz'] ?? raw['example_uz']),
              courseId ?? '',
            ),
            exampleRu: _string(raw['exampleRu'] ?? raw['example_ru']),
            audioSrc: raw['audioSrc'] as String? ?? raw['audio_src'] as String?,
            imageSrc: raw['imageSrc'] as String? ?? raw['image_src'] as String?,
            alt: raw['alt'] as String?,
            altRu: raw['altRu'] as String? ?? raw['alt_ru'] as String?,
          );
        })
        .where((card) => card.id.isNotEmpty && card.front.isNotEmpty)
        .toList(growable: false);
    return items.isEmpty ? null : items;
  }

  static LessonStep _step(
    Map<String, dynamic> raw, {
    required int fallbackNumber,
    required String courseId,
    required String skillId,
    Question? fallbackQuestion,
  }) {
    final rawQuestion =
        raw['interactiveQuestion'] ?? raw['interactive_question'];
    final subtitle = raw['subtitle'] as String?;
    return LessonStep(
      id: _string(raw['id'], 'step_$fallbackNumber'),
      stepNumber:
          (raw['stepNumber'] as num?)?.toInt() ??
          (raw['step_number'] as num?)?.toInt() ??
          fallbackNumber,
      type: _stepType(raw['type']),
      title: updatedCourseText(_string(raw['title']), courseId),
      titleRu: raw['titleRu'] as String? ?? raw['title_ru'] as String?,
      subtitle: subtitle == null ? null : updatedCourseText(subtitle, courseId),
      subtitleRu: raw['subtitleRu'] as String? ?? raw['subtitle_ru'] as String?,
      content: updatedCourseText(_string(raw['content']), courseId),
      contentRu: raw['contentRu'] as String? ?? raw['content_ru'] as String?,
      highlightNotes: _strings(raw['highlightNotes'] ?? raw['highlight_notes'])
          .map((text) => updatedCourseText(text, courseId))
          .toList(growable: false),
      highlightNotesRu: _strings(
        raw['highlightNotesRu'] ?? raw['highlight_notes_ru'],
      ),
      masteryCheckpoint:
          raw['masteryCheckpoint'] as String? ??
          raw['mastery_checkpoint'] as String?,
      formulaData: _formula(raw['formulaData'] ?? raw['formula_data']),
      visualModelData: _visual(
        raw['visualModelData'] ?? raw['visual_model_data'],
      ),
      media: LessonMedia.tryParse(raw['media']),
      flashcards: _flashcards(raw['flashcards'], courseId: courseId),
      computerVisual: _computerVisual(
        raw['computerVisual'] ?? raw['computer_visual'],
      ),
      computerActivity: _computerActivity(
        raw['computerActivity'] ?? raw['computer_activity'],
      ),
      physicsVisual: _physicsVisual(
        raw['physicsVisual'] ?? raw['physics_visual'],
      ),
      physicsLab: _physicsLab(
        raw['physicsLab'] ?? raw['physics_lab'],
      ),
      turkishCarousel: _turkishCarousel(
        raw['turkishCarousel'] ?? raw['turkish_carousel'],
      ),
      turkishGrammarLab: _turkishGrammarLab(
        raw['turkishGrammarLab'] ?? raw['turkish_grammar_lab'],
      ),
      turkishSpeaking: _turkishSpeaking(
        raw['turkishSpeaking'] ?? raw['turkish_speaking'],
      ),
      turkishVocabBank: _turkishVocabBank(
        raw['turkishVocabBank'] ?? raw['turkish_vocab_bank'],
      ),
      interactiveQuestion: rawQuestion is Map
          ? _question(
              Map<String, dynamic>.from(rawQuestion),
              courseId: courseId,
              skillId: skillId,
            )
          : fallbackQuestion,
    );
  }

  static List<TurkishCarouselSlide>? _turkishCarousel(Object? value) {
    if (value is! List) return null;
    final out = <TurkishCarouselSlide>[];
    for (final item in value.whereType<Map>()) {
      final m = Map<String, dynamic>.from(item);
      final turkishText = (m['turkishText'] ?? m['turkish_text'])?.toString().trim() ?? '';
      if (turkishText.isEmpty) continue;
      out.add(
        TurkishCarouselSlide(
          kind: (m['kind']?.toString() ?? 'vocab').trim(),
          badgeUz: (m['badgeUz'] ?? m['badge_uz'])?.toString() ?? '',
          badgeRu: (m['badgeRu'] ?? m['badge_ru'])?.toString() ?? '',
          title: (m['title']?.toString() ?? '').trim(),
          titleRu: (m['titleRu'] ?? m['title_ru'])?.toString(),
          turkishText: turkishText,
          pronunciation: m['pronunciation']?.toString(),
          uzExplanation: (m['uzExplanation'] ?? m['uz_explanation'])?.toString() ?? '',
          ruExplanation: (m['ruExplanation'] ?? m['ru_explanation'])?.toString() ?? '',
          wrongUzbekTransfer: (m['wrongUzbekTransfer'] ?? m['wrong_uzbek_transfer'])?.toString(),
          naturalTurkish: (m['naturalTurkish'] ?? m['natural_turkish'])?.toString(),
        ),
      );
    }
    return out.isEmpty ? null : List.unmodifiable(out);
  }

  static TurkishGrammarLab? _turkishGrammarLab(Object? value) {
    if (value is! Map) return null;
    final m = Map<String, dynamic>.from(value);
    final root = m['root']?.toString().trim() ?? '';
    if (root.isEmpty) return null;
    final chain = <TurkishGrammarChainStep>[];
    if (m['chain'] is List) {
      for (final rawStep in (m['chain'] as List).whereType<Map>()) {
        final s = Map<String, dynamic>.from(rawStep);
        chain.add(
          TurkishGrammarChainStep(
            suffix: s['suffix']?.toString() ?? '',
            surfaceForm: (s['surfaceForm'] ?? s['surface_form'])?.toString() ?? '',
            triggerVowel: (s['triggerVowel'] ?? s['trigger_vowel'])?.toString() ?? '',
            ruleNoteUz: (s['ruleNoteUz'] ?? s['rule_note_uz'])?.toString() ?? '',
            ruleNoteRu: (s['ruleNoteRu'] ?? s['rule_note_ru'])?.toString() ?? '',
            meaningUz: (s['meaningUz'] ?? s['meaning_uz'])?.toString() ?? '',
            meaningRu: (s['meaningRu'] ?? s['meaning_ru'])?.toString() ?? '',
          ),
        );
      }
    }
    return TurkishGrammarLab(
      title: m['title']?.toString() ?? '',
      titleRu: (m['titleRu'] ?? m['title_ru'])?.toString(),
      root: root,
      rootMeaningUz: (m['rootMeaningUz'] ?? m['root_meaning_uz'])?.toString() ?? '',
      rootMeaningRu: (m['rootMeaningRu'] ?? m['root_meaning_ru'])?.toString() ?? '',
      harmonyType: (m['harmonyType'] ?? m['harmony_type'])?.toString() ?? '2-way',
      chain: List.unmodifiable(chain),
      challengePromptUz: (m['challengePromptUz'] ?? m['challenge_prompt_uz'])?.toString() ?? '',
      challengePromptRu: (m['challengePromptRu'] ?? m['challenge_prompt_ru'])?.toString() ?? '',
      challengeStem: (m['challengeStem'] ?? m['challenge_stem'])?.toString() ?? '',
      challengeOptions: _strings(m['challengeOptions'] ?? m['challenge_options']),
      correctOptionIndex: ((m['correctOptionIndex'] ?? m['correct_option_index']) as num?)?.toInt() ?? 0,
      explanationUz: (m['explanationUz'] ?? m['explanation_uz'])?.toString() ?? '',
      explanationRu: (m['explanationRu'] ?? m['explanation_ru'])?.toString() ?? '',
    );
  }

  static TurkishVocabBank? _turkishVocabBank(Object? value) {
    if (value is! Map) return null;
    final m = Map<String, dynamic>.from(value);
    final rawItems = m['items'];
    if (rawItems is! List || rawItems.isEmpty) return null;
    final items = rawItems
        .whereType<Map>()
        .map((entry) {
          final item = Map<String, dynamic>.from(entry);
          return TurkishVocabBankItem(
            id: _string(item['id']),
            lemma: _string(item['lemma']),
            pos: _string(item['pos']),
            uz: _string(item['uz']),
            ru: _string(item['ru']),
            exampleTr: _string(item['exampleTr'] ?? item['example_tr']),
            exampleUz: _string(item['exampleUz'] ?? item['example_uz']),
            exampleRu: _string(item['exampleRu'] ?? item['example_ru']),
            topic: _string(item['topic']),
            cefrLevel: _string(item['cefrLevel'] ?? item['cefr_level']),
          );
        })
        .where((e) => e.lemma.isNotEmpty)
        .toList(growable: false);
    if (items.isEmpty) return null;
    return TurkishVocabBank(
      audioSrc: (m['audioSrc'] ?? m['audio_src'])?.toString(),
      items: items,
    );
  }

  static TurkishSpeakingActivity? _turkishSpeaking(Object? value) {
    if (value is! Map) return null;
    final m = Map<String, dynamic>.from(value);
    final targetPhrase = (m['targetPhrase'] ?? m['target_phrase'])?.toString().trim() ?? '';
    if (targetPhrase.isEmpty) return null;
    return TurkishSpeakingActivity(
      scenario: m['scenario']?.toString() ?? '',
      scenarioRu: (m['scenarioRu'] ?? m['scenario_ru'])?.toString(),
      targetPhrase: targetPhrase,
      pronunciationGuide: (m['pronunciationGuide'] ?? m['pronunciation_guide'])?.toString() ?? '',
      meaningUz: (m['meaningUz'] ?? m['meaning_uz'])?.toString() ?? '',
      meaningRu: (m['meaningRu'] ?? m['meaning_ru'])?.toString() ?? '',
      audioSrc: (m['audioSrc'] ?? m['audio_src'])?.toString(),
      slowAudioSrc: (m['slowAudioSrc'] ?? m['slow_audio_src'])?.toString(),
      roleplayPromptTr: (m['roleplayPromptTr'] ?? m['roleplay_prompt_tr'])?.toString() ?? '',
      roleplayPromptUz: (m['roleplayPromptUz'] ?? m['roleplay_prompt_uz'])?.toString() ?? '',
      roleplayPromptRu: (m['roleplayPromptRu'] ?? m['roleplay_prompt_ru'])?.toString() ?? '',
      modelReplies: _strings(m['modelReplies'] ?? m['model_replies']),
      tipsUz: _strings(m['tipsUz'] ?? m['tips_uz']),
      tipsRu: _strings(m['tipsRu'] ?? m['tips_ru']),
    );
  }

  static List<LessonStep> _steps(
    Object? value, {
    required String courseId,
    required String skillId,
    Question? fallbackQuestion,
  }) {
    if (value is! List) return const [];
    return value
        .whereType<Map>()
        .toList(growable: false)
        .asMap()
        .entries
        .map(
          (entry) => _step(
            Map<String, dynamic>.from(entry.value),
            fallbackNumber: entry.key + 1,
            courseId: courseId,
            skillId: skillId,
            fallbackQuestion:
                _stepType(entry.value['type']) ==
                        LessonStepType.interactiveQuestion ||
                    entry.key == value.length - 1
                ? fallbackQuestion
                : null,
          ),
        )
        .toList(growable: false);
  }

  static Lesson parseLearnerLesson(Map<String, dynamic> inputRaw) {
    if (inputRaw['is_locked'] == true) {
      throw const FormatException(
        'Dars hali oçilmagan. Avval tayanç mavzularni özlaştiring.',
      );
    }
    final courseId = _string(inputRaw['course_id']);
    final raw = Map<String, dynamic>.from(
      normalizeUzbekJson(inputRaw, courseId: courseId) as Map,
    );
    final skillId = _string(raw['skill_id']);
    final rawQuestions = raw['questions'];
    final rawReinforcement = raw['reinforcement_exercise'];
    final firstQuestion =
        rawQuestions is List &&
            rawQuestions.isNotEmpty &&
            rawQuestions.first is Map
        ? _question(
            Map<String, dynamic>.from(rawQuestions.first as Map),
            courseId: courseId,
            skillId: skillId,
          )
        : null;
    final steps = _steps(
      raw['steps'],
      courseId: courseId,
      skillId: skillId,
      fallbackQuestion: firstQuestion,
    );
    final reinforcement = rawReinforcement is Map
        ? _question(
            Map<String, dynamic>.from(rawReinforcement),
            courseId: courseId,
            skillId: skillId,
          )
        : firstQuestion ??
              steps
                  .map((step) => step.interactiveQuestion)
                  .whereType<Question>()
                  .firstOrNull;
    final rawAlternate = raw['alternate_exercise'] ?? raw['alternateExercise'];
    final isValidReinforcement =
        reinforcement != null &&
        reinforcement.id.isNotEmpty &&
        (reinforcement.usesOptionSelection
            ? reinforcement.options.length >= 2
            : reinforcement.mode == QuestionMode.wordMatch
            ? reinforcement.matchPairs.isNotEmpty
            : reinforcement.mode == QuestionMode.sentenceOrder
            ? reinforcement.orderedTokens.isNotEmpty
            : reinforcement.text.trim().isNotEmpty);
    if (!isValidReinforcement) {
      throw const FormatException(
        'Darsning serverda baholanadigan savoli topilmadi.',
      );
    }

    return Lesson(
      id: _string(raw['id']),
      courseId: courseId,
      skillId: skillId,
      skillDomain:
          raw['skillDomain'] as String? ?? raw['skill_domain'] as String?,
      communicativeFocus:
          raw['communicativeFocus'] as String? ??
          raw['communicative_focus'] as String?,
      cefrLevel: raw['cefrLevel'] as String? ?? raw['cefr_level'] as String?,
      moduleId: raw['moduleId'] as String? ?? raw['module_id'] as String?,
      unitId: raw['unitId'] as String? ?? raw['unit_id'] as String?,
      canDoObjective:
          raw['canDoObjective'] as String? ??
          raw['can_do_objective'] as String?,
      canDoObjectiveRu:
          raw['canDoObjectiveRu'] as String? ??
          raw['can_do_objective_ru'] as String?,
      prerequisites: _strings(raw['prerequisites']),
      title: updatedCourseText(_string(raw['title']), courseId),
      titleRu: raw['titleRu'] as String? ?? raw['title_ru'] as String?,
      estimatedMinutes: (raw['estimated_minutes'] as num?)?.toInt() ?? 15,
      summary: updatedCourseText(_string(raw['summary']), courseId),
      summaryRu: raw['summaryRu'] as String? ?? raw['summary_ru'] as String?,
      officialCefrDisclaimerUz:
          raw['officialCefrDisclaimerUz'] as String? ??
          raw['official_cefr_disclaimer_uz'] as String?,
      officialCefrDisclaimerRu:
          raw['officialCefrDisclaimerRu'] as String? ??
          raw['official_cefr_disclaimer_ru'] as String?,
      translationSource:
          raw['translationSource'] as String? ??
          raw['translation_source'] as String? ??
          (raw['metadata'] as Map?)?['translationSource'] as String? ??
          (raw['metadata'] as Map?)?['translation_source'] as String?,
      turkishEditorial: TurkishEditorialStatus.tryParse(
        ((raw['turkish_content'] ?? raw['turkishContent']) as Map?)?['editorial'],
      ),
      isTysMockExam:
          ((raw['turkish_content'] ?? raw['turkishContent']) as Map?)?['tysExam'] !=
              null,
      steps: steps,
      reinforcementExercise: reinforcement,
      alternateExercise: rawAlternate is Map
          ? _question(
              Map<String, dynamic>.from(rawAlternate),
              courseId: courseId,
              skillId: skillId,
            )
          : null,
      requiresMastery:
          courseId != 'course_physics_01' &&
          courseId != 'course_turkish_01' &&
          raw['steps'] is List &&
          (raw['steps'] as List).whereType<Map>().any(
            (step) =>
                step['masteryCheckpoint'] == 'application' ||
                step['masteryCheckpoint'] == 'retrieval',
          ),
    );
  }

  Future<Lesson?> _getCuratedLessonById(
    SupabaseClient client,
    String lessonId,
  ) async {
    final row = await client
        .from('learner_lessons')
        .select('*')
        .eq('id', lessonId)
        .maybeSingle();
    return row == null
        ? null
        : parseLearnerLesson(Map<String, dynamic>.from(row));
  }

  Future<Lesson?> _getGeneratedLessonById(
    SupabaseClient client,
    String lessonId,
  ) async {
    final row = await client
        .from('learner_generated_lessons')
        .select('*')
        .eq('id', lessonId)
        .maybeSingle();
    return row == null
        ? null
        : parseLearnerLesson(Map<String, dynamic>.from(row));
  }

  @override
  Future<Lesson?> getLessonById(String lessonId) async {
    if (!SupabaseConfig.hasRemoteConfiguration &&
        SupabaseConfig.kIncludeInMemoryBanks) {
      return _requireFallback().getLessonById(lessonId);
    }
    final client = _requireClient();
    await _requireAuthenticated(client);
    return await _getCuratedLessonById(client, lessonId) ??
        await _getGeneratedLessonById(client, lessonId);
  }

  static const String baseRoadmapSelectColumns =
      'id, course_id, skill_id, skill_domain, cefr_level, '
      'title, title_ru, description, description_ru, prerequisites, '
      'module_id, module_title, module_title_ru, unit_id, '
      'can_do_objective, can_do_objective_ru, '
      'node_kind, is_checkpoint, has_rich_exercise, task_kind, '
      'required_score, is_reinforcement, target_lesson_id, '
      'estimated_minutes, order_index, is_active';

  @override
  Future<Lesson?> getLessonByCourseAndSkill(
    String courseId,
    String skillId, {
    String? language,
  }) async {
    if (!SupabaseConfig.hasRemoteConfiguration &&
        SupabaseConfig.kIncludeInMemoryBanks) {
      return _requireFallback().getLessonByCourseAndSkill(
        courseId,
        skillId,
        language: language,
      );
    }
    final client = _requireClient();
    await _requireAuthenticated(client);
    final query = client
        .from('learner_lessons')
        .select('*')
        .eq('course_id', courseId)
        .eq('skill_id', skillId);
    final eligible = courseId == mathMasteryCourse
        ? query.eq('is_locked', false)
        : query;
    final row = await eligible
        .order('created_at', ascending: false)
        .limit(1)
        .maybeSingle();
    if (row != null) return parseLearnerLesson(Map<String, dynamic>.from(row));

    final normalizedLanguage =
        (language == 'uz' || language == 'ru' || language == 'en')
        ? language
        : null;
    Map<String, dynamic>? generated;
    if (normalizedLanguage != null) {
      try {
        final scoped = await client
            .from('learner_generated_lessons')
            .select('*')
            .eq('course_id', courseId)
            .eq('skill_id', skillId)
            .eq('language', normalizedLanguage)
            .order('created_at', ascending: false)
            .limit(1)
            .maybeSingle();
        if (scoped != null) {
          generated = Map<String, dynamic>.from(scoped);
        }
      } on PostgrestException catch (error) {
        // Safely fall back when the view does not expose `language` yet.
        if (error.code != '42703' &&
            !error.message.toLowerCase().contains('language')) {
          rethrow;
        }
      }
    }
    if (generated == null) {
      final fallbackGenerated = await client
          .from('learner_generated_lessons')
          .select('*')
          .eq('course_id', courseId)
          .eq('skill_id', skillId)
          .order('created_at', ascending: false)
          .limit(1)
          .maybeSingle();
      if (fallbackGenerated != null) {
        generated = Map<String, dynamic>.from(fallbackGenerated);
      }
    }
    return generated == null ? null : parseLearnerLesson(generated);
  }

  static NodeStatus _nodeStatus(Object? raw) {
    switch (raw?.toString().replaceAll('_', '').toLowerCase()) {
      case 'available':
        return NodeStatus.available;
      case 'inprogress':
        return NodeStatus.inProgress;
      case 'completed':
        return NodeStatus.completed;
      case 'reinforcement':
        return NodeStatus.reinforcement;
      case 'locked':
      default:
        return NodeStatus.locked;
    }
  }

  static LearningNodeKind _nodeKind(Object? raw) {
    switch (raw?.toString().trim().toLowerCase().replaceAll('_', '')) {
      case 'unitcheckpoint':
        return LearningNodeKind.unitCheckpoint;
      case 'levelassessment':
        return LearningNodeKind.levelAssessment;
      default:
        return LearningNodeKind.lesson;
    }
  }

  static LearningPathNode parseRoadmapNode(
    Map<String, dynamic> node, {
    String fallbackCourseId = '',
  }) {
    final resolvedCourseId = _string(node['course_id'], fallbackCourseId);
    final isMathPilot = resolvedCourseId == mathMasteryCourse;
    final hasMasteryFields =
        isMathPilot ||
        node.containsKey('answered') ||
        node.containsKey('required_items');
    final reviewDue = node['review_due'] == true;
    final mastery = hasMasteryFields
        ? NodeMastery(
            state: node['mastery_state']?.toString() ?? 'not_started',
            answered: (node['answered'] as num?)?.toInt() ?? 0,
            correct: (node['correct'] as num?)?.toInt() ?? 0,
            requiredItems: (node['required_items'] as num?)?.toInt() ?? 5,
            passedCheckpoints:
                (node['passed_checkpoints'] as num?)?.toInt() ?? 0,
            requiredCheckpoints:
                (node['required_checkpoints'] as num?)?.toInt() ?? 2,
            reviewDue: reviewDue,
          )
        : null;
    final nodeKind = _nodeKind(node['nodeKind'] ?? node['node_kind']);

    return LearningPathNode(
      id: _string(node['id']),
      courseId: resolvedCourseId,
      skillId: _string(node['skill_id']),
      skillDomain:
          node['skillDomain'] as String? ?? node['skill_domain'] as String?,
      cefrLevel: node['cefrLevel'] as String? ?? node['cefr_level'] as String?,
      moduleId: node['moduleId'] as String? ?? node['module_id'] as String?,
      moduleTitle:
          node['moduleTitle'] as String? ?? node['module_title'] as String?,
      moduleTitleRu:
          node['moduleTitleRu'] as String? ??
          node['module_title_ru'] as String?,
      unitId: node['unitId'] as String? ?? node['unit_id'] as String?,
      canDoObjective:
          node['canDoObjective'] as String? ??
          node['can_do_objective'] as String?,
      canDoObjectiveRu:
          node['canDoObjectiveRu'] as String? ??
          node['can_do_objective_ru'] as String?,
      nodeKind: nodeKind,
      isCheckpoint:
          node['isCheckpoint'] == true ||
          node['is_checkpoint'] == true ||
          nodeKind != LearningNodeKind.lesson,
      hasRichExercise:
          node['hasRichExercise'] == true || node['has_rich_exercise'] == true,
      taskKind: node['taskKind'] as String? ?? node['task_kind'] as String?,
      title: updatedCourseText(
        _string(node['title']),
        resolvedCourseId,
      ),
      titleRu: node['titleRu'] as String? ?? node['title_ru'] as String?,
      description: updatedCourseText(
        _string(node['description']),
        resolvedCourseId,
      ),
      descriptionRu:
          node['descriptionRu'] as String? ?? node['description_ru'] as String?,
      prerequisites: _strings(node['prerequisites']),
      requiredScore: (node['required_score'] as num?)?.toInt() ?? 50,
      status: node['is_reinforcement'] == true
          ? NodeStatus.reinforcement
          : _nodeStatus(node['status']),
      score: (node['score'] as num?)?.toInt(),
      isReinforcement: node['is_reinforcement'] == true,
      targetLessonId: node['target_lesson_id'] as String?,
      estimatedMinutes: (node['estimated_minutes'] as num?)?.toInt() ?? 15,
      order: (node['order_index'] as num?)?.toDouble() ?? 0,
      isOptional: node['is_optional'] == true,
      serverMastery: isMathPilot,
      reviewDue: reviewDue,
      mastery: mastery,
    );
  }

  @override
  Future<List<LearningPathNode>> getBaseRoadmapNodes(String courseId) async {
    if (!SupabaseConfig.hasRemoteConfiguration &&
        SupabaseConfig.kIncludeInMemoryBanks) {
      return _requireFallback().getBaseRoadmapNodes(courseId);
    }
    final client = _requireClient();
    await _requireAuthenticated(client);
    final Object? rows = courseId == mathMasteryCourse
        ? await client.rpc('get_math_progression')
        : await client
              .from('roadmap_nodes')
              .select(baseRoadmapSelectColumns)
              .eq('course_id', courseId)
              .eq('is_active', true)
              .order('order_index');
    if (rows is! List || (courseId == mathMasteryCourse && rows.isEmpty)) {
      throw const FormatException('Ta’lim yöli ma’lumotlari kelmadi.');
    }

    return rows
        .whereType<Map>()
        .map(
          (raw) => parseRoadmapNode(
            Map<String, dynamic>.from(raw),
            fallbackCourseId: courseId,
          ),
        )
        .toList(growable: false);
  }
}
