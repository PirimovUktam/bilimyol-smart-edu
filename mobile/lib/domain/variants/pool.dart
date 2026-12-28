import '../entities/question.dart';
import 'content_hash.dart';
import 'jaccard.dart';
import 'prng.dart';

enum AnswerModeFamily {
  choice,
  text,
  wordMatch,
  sentenceOrder,
  selfAssessed,
}

final RegExp _positionalOptionRefRe = RegExp(
  r"(\b[A-D]\s*(va|yoki|и|или|and|or)\s*[A-D]\b|yuqoridagilar|yuqoridagilardan|barchasi\s+t[oö‘']|hammasi\s+t[oö‘']|hech\s+(qaysi|biri)|все\s+выше|ни\s+один|all\s+of\s+the\s+above|none\s+of\s+the\s+above|both\s+[A-D])",
  caseSensitive: false,
);

bool hasPositionalOptionRef(List<String> options) {
  for (final opt in options) {
    if (_positionalOptionRefRe.hasMatch(opt)) return true;
  }
  return false;
}

({List<int> perm, int newCorrectIndex}) computePoolShufflePermutation(
  int n,
  int correctIndex,
  int seed,
  int avoidIndex,
) {
  final perm = List<int>.generate(n, (i) => i);
  if (n < 2) {
    return (perm: perm, newCorrectIndex: correctIndex);
  }
  final rng = ParkMillerPrng(seed);
  for (var i = n - 1; i >= 1; i -= 1) {
    final j = rng.randInt(0, i);
    final tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  var newCorrectIndex = perm.indexOf(correctIndex);
  if (newCorrectIndex >= 0 &&
      avoidIndex >= 0 &&
      avoidIndex < n &&
      newCorrectIndex == avoidIndex) {
    final offset = 1 + (rng.next() % (n - 1));
    final swapWith = (newCorrectIndex + offset) % n;
    final tmp = perm[newCorrectIndex];
    perm[newCorrectIndex] = perm[swapWith];
    perm[swapWith] = tmp;
    newCorrectIndex = swapWith;
  }
  return (perm: perm, newCorrectIndex: newCorrectIndex);
}

({Question question, int correctIndex, bool shuffled, List<int> perm})
applyPoolChoiceShuffle(Question question, int seed, int avoidIndex) {
  final options = question.options;
  final ci = question.correctIndex;
  final canShuffle =
      question.mode == QuestionMode.multipleChoice &&
      options.length >= 2 &&
      ci >= 0 &&
      ci < options.length &&
      question.dialogueContext.isEmpty &&
      (question.sentenceWithError == null ||
          question.sentenceWithError!.trim().isEmpty) &&
      !hasPositionalOptionRef(options);

  if (!canShuffle) {
    return (
      question: question,
      correctIndex: ci >= 0 ? ci : 0,
      shuffled: false,
      perm: List<int>.generate(options.length, (i) => i),
    );
  }

  final res = computePoolShufflePermutation(
    options.length,
    ci,
    seed,
    avoidIndex,
  );
  final shuffledOptions = [for (final idx in res.perm) options[idx]];
  final variantId =
      'qv_ps_${sha256Hex('${question.id}:${res.perm.join(',')}').substring(0, 20)}';

  final shuffledQuestion = Question(
    id: variantId,
    courseId: question.courseId,
    skillId: question.skillId,
    skillDomain: question.skillDomain,
    cefrLevel: question.cefrLevel,
    physicsTier: question.physicsTier,
    topic: question.topic,
    evaluationMode: question.evaluationMode,
    text: question.text,
    textRu: question.textRu,
    contextSnippet: question.contextSnippet,
    mode: question.mode,
    options: shuffledOptions,
    correctIndex: res.newCorrectIndex,
    acceptedAnswers: question.acceptedAnswers,
    blankTemplate: question.blankTemplate,
    sentenceWithError: question.sentenceWithError,
    dialogueContext: question.dialogueContext,
    matchPairs: question.matchPairs,
    orderedTokens: question.orderedTokens,
    sampleResponse: question.sampleResponse,
    minWords: question.minWords,
    points: question.points,
    rubricCriteria: question.rubricCriteria,
    selfAssessmentNoticeUz: question.selfAssessmentNoticeUz,
    selfAssessmentNoticeRu: question.selfAssessmentNoticeRu,
    mistakeFeedbackByOption: question.mistakeFeedbackByOption,
    media: question.media,
    difficulty: question.difficulty,
    explanation: question.explanation,
    explanationRu: question.explanationRu,
    wrongFeedback: question.wrongFeedback,
    wrongFeedbackRu: question.wrongFeedbackRu,
    formulaLatex: question.formulaLatex,
    audioSimText: question.audioSimText,
    audioSimSpeaker: question.audioSimSpeaker,
    isPlacement: false,
  );

  return (
    question: shuffledQuestion,
    correctIndex: res.newCorrectIndex,
    shuffled: true,
    perm: res.perm,
  );
}

int _difficultyRank(QuestionDifficulty d) {
  switch (d) {
    case QuestionDifficulty.easy:
      return 0;
    case QuestionDifficulty.medium:
      return 1;
    case QuestionDifficulty.hard:
      return 2;
  }
}

AnswerModeFamily getAnswerModeFamily(QuestionMode mode) {
  switch (mode) {
    case QuestionMode.speakingPrompt:
    case QuestionMode.writingPrompt:
      return AnswerModeFamily.selfAssessed;
    case QuestionMode.textInput:
    case QuestionMode.fillBlank:
      return AnswerModeFamily.text;
    case QuestionMode.wordMatch:
      return AnswerModeFamily.wordMatch;
    case QuestionMode.sentenceOrder:
      return AnswerModeFamily.sentenceOrder;
    case QuestionMode.multipleChoice:
    case QuestionMode.errorCorrection:
    case QuestionMode.conversationCompletion:
      return AnswerModeFamily.choice;
  }
}

enum PoolCandidateSource {
  lessonReinforcement,
  lessonAlternate,
  questionBank,
}

class PoolCandidate {
  final Question question;
  final String gradedSkillId;
  final PoolCandidateSource source;
  final String? lessonId;
  final String? moduleId;
  final String? topic;

  const PoolCandidate({
    required this.question,
    required this.gradedSkillId,
    required this.source,
    this.lessonId,
    this.moduleId,
    this.topic,
  });
}

class PoolSelectionContext {
  final Question base;
  final String gradedSkillId;
  final String lessonId;
  final Set<String> lessonStepQuestionIds;
  final String? moduleId;
  final String? topic;
  final String userId;

  const PoolSelectionContext({
    required this.base,
    required this.gradedSkillId,
    required this.lessonId,
    required this.lessonStepQuestionIds,
    this.moduleId,
    this.topic,
    this.userId = 'demo',
  });
}

class VariantHistory {
  final Set<String> seenQuestionIds;
  final Set<String> seenContentHashes;
  final List<String> priorTexts;
  int lastCorrectIndex;
  int attemptCount;

  VariantHistory({
    Set<String>? seenQuestionIds,
    Set<String>? seenContentHashes,
    List<String>? priorTexts,
    this.lastCorrectIndex = -1,
    this.attemptCount = 0,
  }) : seenQuestionIds = seenQuestionIds ?? <String>{},
       seenContentHashes = seenContentHashes ?? <String>{},
       priorTexts = priorTexts ?? <String>[];
}

class SelectedPoolVariant {
  final PoolCandidate candidate;
  final String contentHash;
  final int rank;

  const SelectedPoolVariant({
    required this.candidate,
    required this.contentHash,
    required this.rank,
  });
}

SelectedPoolVariant? selectPoolVariant(
  PoolSelectionContext ctx,
  List<PoolCandidate> catalog,
  VariantHistory history,
) {
  final baseFamily = getAnswerModeFamily(ctx.base.mode);
  if (baseFamily == AnswerModeFamily.selfAssessed) return null;

  final baseQuestionSkill = ctx.base.skillId.trim();
  final baseCefr = (ctx.base.cefrLevel ?? '').trim();
  final baseDifficulty = ctx.base.difficulty;
  if (baseDifficulty == null) return null;
  final baseDiffNum = _difficultyRank(baseDifficulty);

  final qualified = <({
    PoolCandidate candidate,
    String contentHash,
    int rank,
    String tieBreak,
  })>[];

  for (final cand in catalog) {
    final q = cand.question;
    if (q.id.isEmpty || q.isPlacement) continue;
    if (q.id == ctx.base.id) continue;
    if (ctx.lessonStepQuestionIds.contains(q.id)) continue;
    if (history.seenQuestionIds.contains(q.id)) continue;

    if (q.courseId != ctx.base.courseId) continue;
    if (cand.gradedSkillId != ctx.gradedSkillId) continue;
    final candSkill = q.skillId.trim();
    final exactSubSkill =
        baseQuestionSkill.isEmpty ||
        candSkill.isEmpty ||
        baseQuestionSkill == candSkill;

    final candFamily = getAnswerModeFamily(q.mode);
    if (candFamily == AnswerModeFamily.selfAssessed) continue;

    final candCefr = (q.cefrLevel ?? '').trim();
    if (baseCefr.isNotEmpty && candCefr.isNotEmpty && candCefr != baseCefr) {
      continue;
    }

    final exactCefr = baseCefr.isEmpty || candCefr == baseCefr;
    final candidateDifficulty = q.difficulty;
    if (candidateDifficulty == null) continue;
    final exactDiff = candidateDifficulty == baseDifficulty;
    final diffDist = (_difficultyRank(candidateDifficulty) - baseDiffNum).abs();
    final sameFamily = candFamily == baseFamily;

    final contentHash = computeQuestionContentHash(
      q.text,
      contextSnippet: q.contextSnippet,
      options: q.options,
    );
    if (history.seenContentHashes.contains(contentHash)) continue;

    var tooSimilar = computeTextJaccard(q.text, ctx.base.text) >= 0.85;
    if (!tooSimilar) {
      for (final prior in history.priorTexts) {
        if (computeTextJaccard(q.text, prior) >= 0.85) {
          tooSimilar = true;
          break;
        }
      }
    }
    if (tooSimilar) continue;

    final isSameLessonAux =
        cand.lessonId == ctx.lessonId &&
        (cand.source == PoolCandidateSource.lessonReinforcement ||
            cand.source == PoolCandidateSource.lessonAlternate);

    int rank;
    if (exactSubSkill && sameFamily && exactDiff && exactCefr) {
      if (isSameLessonAux) {
        rank = 1;
      } else if (ctx.moduleId != null &&
          cand.moduleId != null &&
          cand.moduleId == ctx.moduleId) {
        rank = 2;
      } else if ((ctx.topic != null &&
              cand.topic != null &&
              cand.topic == ctx.topic) ||
          (ctx.base.topic != null &&
              q.topic != null &&
              q.topic == ctx.base.topic)) {
        rank = 3;
      } else {
        rank = 4;
      }
    } else if (exactSubSkill && sameFamily && diffDist <= 1) {
      rank = 5;
    } else if (exactSubSkill && sameFamily) {
      rank = 6;
    } else if (exactSubSkill && isSameLessonAux) {
      rank = 7;
    } else if (exactSubSkill && candFamily == AnswerModeFamily.choice) {
      rank = 8;
    } else if (exactSubSkill) {
      rank = 9;
    } else {
      rank = 10;
    }

    final tieBreak = sha256Hex('${ctx.userId}|${ctx.base.id}|${q.id}');
    qualified.add((
      candidate: cand,
      contentHash: contentHash,
      rank: rank,
      tieBreak: tieBreak,
    ));
  }

  if (qualified.isEmpty) return null;

  qualified.sort((a, b) {
    if (a.rank != b.rank) return a.rank.compareTo(b.rank);
    return a.tieBreak.compareTo(b.tieBreak);
  });

  final best = qualified.first;
  return SelectedPoolVariant(
    candidate: best.candidate,
    contentHash: best.contentHash,
    rank: best.rank,
  );
}
