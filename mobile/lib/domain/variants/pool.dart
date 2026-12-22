import '../entities/question.dart';
import 'content_hash.dart';
import 'jaccard.dart';

enum AnswerModeFamily {
  choice,
  text,
  wordMatch,
  sentenceOrder,
  selfAssessed,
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
    if (baseQuestionSkill.isNotEmpty &&
        candSkill.isNotEmpty &&
        baseQuestionSkill != candSkill) {
      continue;
    }
    if (q.difficulty != ctx.base.difficulty) continue;
    if (getAnswerModeFamily(q.mode) != baseFamily) continue;
    if (baseCefr.isNotEmpty && (q.cefrLevel ?? '').trim() != baseCefr) {
      continue;
    }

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

    var rank = 4;
    if (cand.lessonId == ctx.lessonId &&
        (cand.source == PoolCandidateSource.lessonReinforcement ||
            cand.source == PoolCandidateSource.lessonAlternate)) {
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
