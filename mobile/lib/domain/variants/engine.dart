import '../entities/question.dart';
import 'content_hash.dart';
import 'generators.dart';
import 'jaccard.dart';
import 'pool.dart';

class AiGeneratedVariantDraft {
  final String text;
  final String? textRu;
  final String? contextSnippet;
  final List<String> options;
  final int correctIndex;
  final String explanation;
  final String? explanationRu;
  final String? wrongFeedback;
  final String? wrongFeedbackRu;

  const AiGeneratedVariantDraft({
    required this.text,
    this.textRu,
    this.contextSnippet,
    required this.options,
    required this.correctIndex,
    required this.explanation,
    this.explanationRu,
    this.wrongFeedback,
    this.wrongFeedbackRu,
  });
}

class IssuedVariantMeta {
  final String baseQuestionId;
  final String variantQuestionId;
  final String kind; // 'parametric' | 'pool' | 'ai'
  final String? templateId;
  final int? generationSeed;
  final String contentHash;
  final int attemptNo;
  final int correctIndex;
  final List<String> acceptedAnswers;
  final String explanation;
  final String? explanationRu;
  final String? wrongFeedback;
  final String? wrongFeedbackRu;
  final List<WordMatchPair> matchPairs;
  final List<String> orderedTokens;

  const IssuedVariantMeta({
    required this.baseQuestionId,
    required this.variantQuestionId,
    required this.kind,
    this.templateId,
    this.generationSeed,
    required this.contentHash,
    required this.attemptNo,
    required this.correctIndex,
    this.acceptedAnswers = const <String>[],
    required this.explanation,
    this.explanationRu,
    this.wrongFeedback,
    this.wrongFeedbackRu,
    this.matchPairs = const <WordMatchPair>[],
    this.orderedTokens = const <String>[],
  });
}

enum IssueVariantStatus { issued, notNeeded, exhausted }

class IssueVariantResult {
  final IssueVariantStatus status;
  final Question? question;
  final IssuedVariantMeta? meta;

  const IssueVariantResult({
    required this.status,
    this.question,
    this.meta,
  });
}

Question sanitizeVariantForClient(Question q, String gradedSkillId) {
  return Question(
    id: q.id,
    courseId: q.courseId,
    skillId: gradedSkillId,
    skillDomain: q.skillDomain,
    cefrLevel: q.cefrLevel,
    physicsTier: q.physicsTier,
    topic: q.topic,
    evaluationMode: q.evaluationMode,
    text: q.text,
    textRu: q.textRu,
    contextSnippet: q.contextSnippet,
    mode: q.mode,
    options: List<String>.from(q.options),
    correctIndex: -1,
    acceptedAnswers: const <String>[],
    blankTemplate: q.blankTemplate,
    sentenceWithError: q.sentenceWithError,
    dialogueContext: List<String>.from(q.dialogueContext),
    matchPairs: List<WordMatchPair>.from(q.matchPairs),
    orderedTokens: List<String>.from(q.orderedTokens),
    sampleResponse: q.sampleResponse,
    minWords: q.minWords,
    points: q.points,
    rubricCriteria: List<RubricCriterion>.from(q.rubricCriteria),
    selfAssessmentNoticeUz: q.selfAssessmentNoticeUz,
    selfAssessmentNoticeRu: q.selfAssessmentNoticeRu,
    mistakeFeedbackByOption: const <String, LocalizedFeedback>{},
    media: q.media,
    difficulty: q.difficulty,
    explanation: '',
    explanationRu: null,
    wrongFeedback: q.wrongFeedback,
    wrongFeedbackRu: q.wrongFeedbackRu,
    formulaLatex: q.formulaLatex,
    audioSimText: q.audioSimText,
    audioSimSpeaker: q.audioSimSpeaker,
    isPlacement: false,
  );
}

Future<IssueVariantResult> issueVariant({
  required Question base,
  required String gradedSkillId,
  required String lessonId,
  required Set<String> lessonStepQuestionIds,
  String? moduleId,
  String? topic,
  String userId = 'demo',
  required List<PoolCandidate> catalog,
  required Map<String, String> templates,
  required VariantHistory history,
  Future<AiGeneratedVariantDraft?> Function()? aiGenerator,
  required int Function(int tryNo) seedFor,
}) async {
  final family = getAnswerModeFamily(base.mode);
  if (family == AnswerModeFamily.selfAssessed) {
    return const IssueVariantResult(status: IssueVariantStatus.notNeeded);
  }

  final nextAttemptNo = history.attemptCount + 1;
  final avoidIndex = history.lastCorrectIndex;

  // Tier 1: Parametric deterministic generator
  final templateKind = templates[base.id];
  if (templateKind != null && base.mode == QuestionMode.multipleChoice) {
    for (var tryNo = 1; tryNo <= 25; tryNo++) {
      final seed = seedFor(tryNo);
      final out = generateParametricVariant(
        templateKind,
        seed,
        avoidIndex: avoidIndex,
      );
      if (!validateParametricVariant(templateKind, out)) continue;
      if (history.seenContentHashes.contains(out.contentHash)) continue;

      final variantId =
          'qv_${sha256Hex('$gradedSkillId|${out.contentHash}').substring(0, 24)}';
      if (variantId == base.id || history.seenQuestionIds.contains(variantId)) {
        continue;
      }

      final rawQuestion = Question(
        id: variantId,
        courseId: base.courseId,
        skillId: gradedSkillId,
        skillDomain: base.skillDomain,
        cefrLevel: base.cefrLevel,
        physicsTier: base.physicsTier,
        topic: base.topic,
        mode: QuestionMode.multipleChoice,
        text: out.textUz,
        textRu: out.textRu,
        options: out.options,
        correctIndex: -1,
        difficulty: base.difficulty,
        explanation: '',
        wrongFeedback: out.wrongFeedbackUz,
        wrongFeedbackRu: out.wrongFeedbackRu,
      );

      return IssueVariantResult(
        status: IssueVariantStatus.issued,
        question: sanitizeVariantForClient(rawQuestion, gradedSkillId),
        meta: IssuedVariantMeta(
          baseQuestionId: base.id,
          variantQuestionId: variantId,
          kind: 'parametric',
          templateId: templateKind,
          generationSeed: seed,
          contentHash: out.contentHash,
          attemptNo: nextAttemptNo,
          correctIndex: out.correctIndex,
          explanation: out.explanationUz,
          explanationRu: out.explanationRu,
          wrongFeedback: out.wrongFeedbackUz,
          wrongFeedbackRu: out.wrongFeedbackRu,
        ),
      );
    }
  }

  // Tier 2: Curated equivalent question pool
  final poolHit = selectPoolVariant(
    PoolSelectionContext(
      base: base,
      gradedSkillId: gradedSkillId,
      lessonId: lessonId,
      lessonStepQuestionIds: lessonStepQuestionIds,
      moduleId: moduleId,
      topic: topic,
      userId: userId,
    ),
    catalog,
    history,
  );
  if (poolHit != null) {
    final picked = poolHit.candidate.question;
    final shuffleSeed = seedFor(1);
    final shuffled = applyPoolChoiceShuffle(picked, shuffleSeed, avoidIndex);
    return IssueVariantResult(
      status: IssueVariantStatus.issued,
      question: sanitizeVariantForClient(shuffled.question, gradedSkillId),
      meta: IssuedVariantMeta(
        baseQuestionId: base.id,
        variantQuestionId: shuffled.question.id,
        kind: 'pool',
        generationSeed: shuffled.shuffled ? shuffleSeed : null,
        contentHash: poolHit.contentHash,
        attemptNo: nextAttemptNo,
        correctIndex: shuffled.correctIndex,
        acceptedAnswers: picked.acceptedAnswers,
        explanation: picked.explanation,
        explanationRu: picked.explanationRu,
        wrongFeedback: picked.wrongFeedback,
        wrongFeedbackRu: picked.wrongFeedbackRu,
        matchPairs: picked.matchPairs,
        orderedTokens: picked.orderedTokens,
      ),
    );
  }

  // Tier 3: AI generation (non-math choice bases only)
  if (aiGenerator != null &&
      family == AnswerModeFamily.choice &&
      base.courseId != 'course_math_01') {
    try {
      final draft = await aiGenerator();
      if (draft != null) {
        final text = draft.text.trim();
        final options = draft.options
            .map((o) => o.trim())
            .where((o) => o.isNotEmpty)
            .toList();
        final explanation = draft.explanation.trim();
        final validIndex =
            draft.correctIndex >= 0 && draft.correctIndex < options.length;

        if (text.isNotEmpty &&
            options.length == 4 &&
            options.toSet().length == 4 &&
            validIndex &&
            explanation.isNotEmpty) {
          final adjustedOptions = List<String>.from(options);
          var correctIndex = draft.correctIndex;
          if (avoidIndex >= 0 &&
              avoidIndex <= 3 &&
              correctIndex == avoidIndex) {
            final swapWith = (correctIndex + 1) % 4;
            final tmp = adjustedOptions[correctIndex];
            adjustedOptions[correctIndex] = adjustedOptions[swapWith];
            adjustedOptions[swapWith] = tmp;
            correctIndex = swapWith;
          }

          final contentHash = computeQuestionContentHash(
            text,
            contextSnippet: draft.contextSnippet,
            options: adjustedOptions,
          );
          final dupHash = history.seenContentHashes.contains(contentHash);
          final tooSimilar =
              computeTextJaccard(text, base.text) >= 0.85 ||
              history.priorTexts.any((p) => computeTextJaccard(text, p) >= 0.85);

          if (!dupHash && !tooSimilar) {
            final variantId = 'qv_ai_${contentHash.substring(0, 22)}';
            if (variantId != base.id &&
                !history.seenQuestionIds.contains(variantId)) {
              final rawQuestion = Question(
                id: variantId,
                courseId: base.courseId,
                skillId: gradedSkillId,
                cefrLevel: base.cefrLevel,
                topic: base.topic,
                mode: base.mode,
                text: text,
                textRu: draft.textRu,
                contextSnippet: draft.contextSnippet,
                options: adjustedOptions,
                correctIndex: -1,
                difficulty: base.difficulty,
                explanation: '',
                wrongFeedback: draft.wrongFeedback,
                wrongFeedbackRu: draft.wrongFeedbackRu,
              );
              return IssueVariantResult(
                status: IssueVariantStatus.issued,
                question: sanitizeVariantForClient(rawQuestion, gradedSkillId),
                meta: IssuedVariantMeta(
                  baseQuestionId: base.id,
                  variantQuestionId: variantId,
                  kind: 'ai',
                  contentHash: contentHash,
                  attemptNo: nextAttemptNo,
                  correctIndex: correctIndex,
                  explanation: explanation,
                  explanationRu: draft.explanationRu,
                  wrongFeedback: draft.wrongFeedback,
                  wrongFeedbackRu: draft.wrongFeedbackRu,
                ),
              );
            }
          }
        }
      }
    } catch (_) {
      // Treat AI failure as unavailable
    }
  }

  return const IssueVariantResult(status: IssueVariantStatus.exhausted);
}
