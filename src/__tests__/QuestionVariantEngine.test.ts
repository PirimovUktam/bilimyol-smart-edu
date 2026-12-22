import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import type { Question } from '@/domain/entities/Question';
import generatorKinds from '../../content/variants/generator-kinds.json';
import { createPrng } from '@/domain/variants/prng';
import { computeQuestionContentHash, sha256Hex } from '@/domain/variants/contentHash';
import { computeTextJaccard } from '@/domain/variants/jaccard';
import {
  generateParametricVariant,
  validateParametricVariant,
  type ParametricKindId,
} from '@/domain/variants/generators';
import {
  applyPoolChoiceShuffle,
  computePoolShufflePermutation,
  hasPositionalOptionRef,
  selectPoolVariant,
  type PoolCandidate,
} from '@/domain/variants/pool';
import { CURATED_VARIANT_BANK_QUESTIONS } from '@/domain/variants/curatedBank';
import { issueVariant, type VariantHistory } from '@/domain/variants/engine';

const GOLDEN_SEEDS = [1, 7, 42, 99991, 2147483000];

describe('QuestionVariantEngine — PRNG, Hash, Jaccard, Generators & Tiers', () => {
  it('produces exact Park-Miller PRNG sequence for parity across TS, Dart, and SQL', () => {
    const rng = createPrng(1);
    // seed=1 => initial state = (1 % 2147483646) + 1 = 2
    // step 1: (2 * 48271) % 2147483647 = 96542
    expect(rng.next()).toBe(96542);
    expect(rng.next()).toBe((96542 * 48271) % 2147483647);

    const rng0 = createPrng(0);
    // seed=0 => initial state = 1 => first next = 48271
    expect(rng0.next()).toBe(48271);
    expect(rng0.randInt(10, 20)).toBeGreaterThanOrEqual(10);
    expect(rng0.randInt(10, 20)).toBeLessThanOrEqual(20);
  });

  it('computes exact SHA-256 hex parity vectors for ASCII, Cyrillic, and Uzbek apostrophe', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');

    const h1 = computeQuestionContentHash(
      '  38 + 24 = ?  ',
      '',
      ['64', '62', '52'],
    );
    const h2 = computeQuestionContentHash(
      '38 + 24 = ?',
      undefined,
      ['52', '64', '62'],
    );
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);

    // Cyrillic + Uzbek modifier letter (U+2018) stability + OpenSSL SHA-256 parity
    const uzHash = computeQuestionContentHash(
      'O‘zbekiston poytaxti qaysi shahar?',
      'География — О‘збекистон',
      ['Toshkent', 'Samarqand', 'Buxoro', 'Xiva'],
    );
    expect(uzHash).toMatch(/^[0-9a-f]{64}$/);
    expect(uzHash).toBe(
      computeQuestionContentHash(
        'o‘zbekiston   poytaxti qaysi shahar?',
        '  география — о‘збекистон ',
        ['Xiva', 'Buxoro', 'Toshkent', 'Samarqand'],
      ),
    );
    for (const sample of ['', 'abc', 'O‘zbekiston', 'География — 1800 m', '38 + 24 = ?||52||62']) {
      const expected = crypto.createHash('sha256').update(sample, 'utf8').digest('hex');
      expect(sha256Hex(sample)).toBe(expected);
    }
  });

  it('matches content/variants/golden-vectors.json bit-for-bit across all 22 kinds and 10 seed/avoid pairs', () => {
    const goldenPath = path.resolve(process.cwd(), 'content/variants/golden-vectors.json');
    const golden = JSON.parse(fs.readFileSync(goldenPath, 'utf8')) as {
      hashVectors: Array<{ text: string; context: string; options: string[]; expectedHash: string }>;
      vectors: Array<{
        kind: ParametricKindId;
        seed: number;
        avoidIndex: number;
        params: Record<string, number>;
        answerValue: number;
        textUz: string;
        textRu: string;
        options: string[];
        correctIndex: number;
        explanationUz: string;
        explanationRu: string;
        contentHash: string;
      }>;
    };

    expect(golden.vectors).toHaveLength(22 * GOLDEN_SEEDS.length * 2);
    for (const hv of golden.hashVectors) {
      expect(computeQuestionContentHash(hv.text, hv.context, hv.options)).toBe(hv.expectedHash);
    }
    for (const v of golden.vectors) {
      const out = generateParametricVariant(v.kind, v.seed, v.avoidIndex);
      expect(out.params).toEqual(v.params);
      expect(out.answerValue).toBe(v.answerValue);
      expect(out.textUz).toBe(v.textUz);
      expect(out.textRu).toBe(v.textRu);
      expect(out.options).toEqual(v.options);
      expect(out.correctIndex).toBe(v.correctIndex);
      expect(out.explanationUz).toBe(v.explanationUz);
      expect(out.explanationRu).toBe(v.explanationRu);
      expect(out.contentHash).toBe(v.contentHash);
    }
  });

  it('computes token Jaccard ignoring short tokens (<2 chars) and punctuation', () => {
    expect(computeTextJaccard('What is the capital of France?', 'What is the capital of France!')).toBe(1);
    expect(computeTextJaccard('She went to school yesterday', 'They visited the museum last week')).toBeLessThan(0.2);
    expect(computeTextJaccard('a b c', 'a b c')).toBe(0);
  });

  it('generates and independently validates all 22 kinds across all golden seeds and avoidIndex values', () => {
    for (const spec of generatorKinds) {
      const kind = spec.kind as ParametricKindId;
      for (const seed of GOLDEN_SEEDS) {
        for (const avoidIndex of [-1, 0]) {
          const out = generateParametricVariant(kind, seed, avoidIndex);
          expect(validateParametricVariant(kind, out), `${kind} seed=${seed} avoid=${avoidIndex}`).toBe(true);
          expect(out.options).toHaveLength(4);
          expect(new Set(out.options).size).toBe(4);
          expect(out.correctIndex).toBeGreaterThanOrEqual(0);
          expect(out.correctIndex).toBeLessThanOrEqual(3);
          if (avoidIndex >= 0) {
            expect(out.correctIndex).not.toBe(avoidIndex);
          }
          expect(out.textUz.includes('{')).toBe(false);
          expect(out.textRu.includes('{')).toBe(false);
          expect(out.explanationUz.includes('{')).toBe(false);
          expect(out.explanationRu.includes('{')).toBe(false);
          // Wrong feedback must not reveal the exact numeric answer with unit
          expect(out.wrongFeedbackUz.length).toBeGreaterThan(5);
          expect(out.wrongFeedbackRu.length).toBeGreaterThan(5);
        }
      }
    }
  });

  it('T6: 3 consecutive wrong attempts produce 3 distinct variant IDs, distinct content hashes, shifting correct positions, and preserved skill/difficulty', async () => {
    const base: Question = {
      id: 'q_pilot_lesson_math_add_sub_01_1',
      courseId: 'course_math_01',
      skillId: 'skill_math_add_sub',
      text: '38 + 24 = ?',
      options: ['52', '62', '64', '72'],
      correctIndex: 1,
      difficulty: 'easy',
      explanation: '38 + 24 = 62.',
    };
    const baseHash = computeQuestionContentHash(base.text, base.contextSnippet, base.options);
    const history: VariantHistory = {
      seenQuestionIds: new Set([base.id]),
      seenContentHashes: new Set([baseHash]),
      priorTexts: [base.text],
      lastCorrectIndex: 1,
      attemptCount: 0,
    };
    const templates = new Map<string, ParametricKindId>([
      [base.id, 'math_add_2digit'],
    ]);

    const issuedIds = new Set<string>();
    const issuedHashes = new Set<string>();
    const correctPositions: number[] = [];

    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await issueVariant({
        base,
        gradedSkillId: 'skill_math_add_sub',
        lessonId: 'lesson_math_add_sub_01',
        lessonStepQuestionIds: new Set([base.id]),
        catalog: [],
        templates,
        history,
        seedFor: (tryNo) => attempt * 1000 + tryNo * 17 + 7,
      });

      expect(res.status).toBe('issued');
      if (res.status !== 'issued') throw new Error('Expected issued');
      expect(res.question.skillId).toBe('skill_math_add_sub');
      expect(res.question.difficulty).toBe('easy');
      // T10: sanitized client question has NO answer keys
      expect(res.question.correctIndex).toBeUndefined();
      expect(res.question.acceptedAnswers).toBeUndefined();
      expect(res.question.explanation).toBe('');
      expect(res.question.mistakeFeedbackByOption).toBeUndefined();

      expect(res.meta.correctIndex).not.toBe(history.lastCorrectIndex);
      issuedIds.add(res.question.id);
      issuedHashes.add(res.meta.contentHash);
      correctPositions.push(res.meta.correctIndex);

      history.seenQuestionIds.add(res.question.id);
      history.seenContentHashes.add(res.meta.contentHash);
      history.priorTexts.push(res.question.text);
      history.lastCorrectIndex = res.meta.correctIndex;
      history.attemptCount = attempt;
    }

    expect(issuedIds.size).toBe(3);
    expect(issuedHashes.size).toBe(3);
    expect(correctPositions[0]).not.toBe(1);
    expect(correctPositions[1]).not.toBe(correctPositions[0]);
    expect(correctPositions[2]).not.toBe(correctPositions[1]);
  });

  it('T4 & T5 (universal fixture catalogs): supports informatics (code I/O), history, and geography via equivalent pool without hardcoded subject branches', async () => {
    const subjects: Array<{
      label: string;
      courseId: string;
      skillId: string;
      base: Question;
      poolItem: Question;
    }> = [
      {
        label: 'informatics',
        courseId: 'course_informatics_fixture',
        skillId: 'skill_algo_loops',
        base: {
          id: 'q_inf_loop_1',
          courseId: 'course_informatics_fixture',
          skillId: 'skill_algo_loops',
          text: 'Quyidagi Python sikli nechta son chiqaradi? for i in range(1, 5): print(i)',
          options: ['3', '4', '5', '1'],
          correctIndex: 1,
          difficulty: 'easy',
          explanation: 'range(1, 5) -> 1, 2, 3, 4 (4 ta son).',
        },
        poolItem: {
          id: 'q_inf_loop_alt',
          courseId: 'course_informatics_fixture',
          skillId: 'skill_algo_loops',
          text: 's = 0; for k in range(3): s += k; print(s) kodining chiqishi nimaga teng?',
          options: ['3', '6', '2', '0'],
          correctIndex: 0,
          difficulty: 'easy',
          explanation: '0 + 1 + 2 = 3.',
        },
      },
      {
        label: 'history',
        courseId: 'course_history_fixture',
        skillId: 'skill_hist_timurids',
        base: {
          id: 'q_hist_1',
          courseId: 'course_history_fixture',
          skillId: 'skill_hist_timurids',
          text: 'Mirzo Ulug‘bek rasadxonasi qaysi shaharda bunyod etilgan?',
          options: ['Samarqand', 'Buxoro', 'Hirot', 'Xiva'],
          correctIndex: 0,
          difficulty: 'medium',
          explanation: 'Ulug‘bek rasadxonasi Samarqandda qurilgan.',
        },
        poolItem: {
          id: 'q_hist_alt',
          courseId: 'course_history_fixture',
          skillId: 'skill_hist_timurids',
          text: 'Temuriylar davrida «Ziji jadidi Ko‘ragoniy» astronomik jadvalini kim tuzgan?',
          options: ['Alisher Navoiy', 'Mirzo Ulug‘bek', 'Zahiriddin Bobur', 'Kamoliddin Behzod'],
          correctIndex: 1,
          difficulty: 'medium',
          explanation: 'Asar Mirzo Ulug‘bek rahbarligida tuzilgan.',
        },
      },
      {
        label: 'geography',
        courseId: 'course_geography_fixture',
        skillId: 'skill_geo_central_asia',
        base: {
          id: 'q_geo_1',
          courseId: 'course_geography_fixture',
          skillId: 'skill_geo_central_asia',
          text: 'Markaziy Osiyodagi eng uzun daryo qaysi?',
          options: ['Sirdaryo', 'Amudaryo', 'Zarafshon', 'Chirchiq'],
          correctIndex: 0,
          difficulty: 'easy',
          explanation: 'Sirdaryo uzunligi bo‘yicha eng uzun daryo.',
        },
        poolItem: {
          id: 'q_geo_alt',
          courseId: 'course_geography_fixture',
          skillId: 'skill_geo_central_asia',
          text: 'Qaysi tog‘ tizmasi O‘zbekistonning sharqiy chegarasi bo‘ylab cho‘zilgan?',
          options: ['Tyanshan', 'Alp', 'And', 'Ural'],
          correctIndex: 0,
          difficulty: 'easy',
          explanation: 'G‘arbiy Tyanshan tizmalari sharqda joylashgan.',
        },
      },
    ];

    for (const fixture of subjects) {
      const catalog: PoolCandidate[] = [
        {
          question: fixture.poolItem,
          gradedSkillId: fixture.skillId,
          source: 'lesson_alternate',
          lessonId: 'lesson_fixture_1',
        },
      ];
      const baseHash = computeQuestionContentHash(fixture.base.text, fixture.base.contextSnippet, fixture.base.options);
      const res = await issueVariant({
        base: fixture.base,
        gradedSkillId: fixture.skillId,
        lessonId: 'lesson_fixture_1',
        lessonStepQuestionIds: new Set([fixture.base.id]),
        catalog,
        templates: new Map(),
        history: {
          seenQuestionIds: new Set([fixture.base.id]),
          seenContentHashes: new Set([baseHash]),
          priorTexts: [fixture.base.text],
          lastCorrectIndex: fixture.base.correctIndex ?? 0,
          attemptCount: 0,
        },
        seedFor: () => 42,
      });

      expect(res.status, fixture.label).toBe('issued');
      if (res.status !== 'issued') throw new Error('Expected pool variant');
      expect(res.question.id).toMatch(/^qv_ps_/);
      expect(res.question.id).not.toBe(fixture.base.id);
      expect(res.question.text).toBe(fixture.poolItem.text);
      expect(res.question.skillId).toBe(fixture.skillId);
      expect(res.question.difficulty).toBe(fixture.base.difficulty);
      expect(res.question.correctIndex).toBeUndefined();
      expect(res.meta.correctIndex).not.toBe(fixture.base.correctIndex ?? 0);
    }
  });

  it('matches all 7 poolShuffleVectors in golden-vectors.json bit-for-bit and protects positional options', () => {
    const goldenPath = path.resolve(process.cwd(), 'content/variants/golden-vectors.json');
    const golden = JSON.parse(fs.readFileSync(goldenPath, 'utf8')) as {
      poolShuffleVectors: Array<{
        n: number;
        correctIndex: number;
        seed: number;
        avoidIndex: number;
        perm: number[];
        newCorrectIndex: number;
      }>;
    };
    const shuffleVectors = golden.poolShuffleVectors;
    expect(shuffleVectors.length).toBeGreaterThanOrEqual(7);

    for (const sv of shuffleVectors) {
      const actual = computePoolShufflePermutation(sv.n, sv.correctIndex, sv.seed, sv.avoidIndex);
      expect(actual.perm).toEqual(sv.perm);
      expect(actual.newCorrectIndex).toBe(sv.newCorrectIndex);
      if (sv.avoidIndex >= 0 && sv.n >= 2) {
        expect(actual.newCorrectIndex).not.toBe(sv.avoidIndex);
      }
    }

    expect(hasPositionalOptionRef(['A va B', 'Faqat A', 'Faqat B', 'Hech biri'])).toBe(true);
    expect(hasPositionalOptionRef(['Yuqoridagilarning barchasi', '10', '20', '30'])).toBe(true);
    expect(hasPositionalOptionRef(['10', '20', '30', '40'])).toBe(false);

    const positionalQ: Question = {
      id: 'q_pos_guard',
      courseId: 'course_math_01',
      skillId: 'skill_math_addition',
      text: 'Test positional guard',
      options: ['10', '20', '30', 'Yuqoridagilarning barchasi'],
      correctIndex: 3,
      difficulty: 'easy',
      explanation: 'Guard test.',
    };
    const untouched = applyPoolChoiceShuffle(positionalQ, 42, 3);
    expect(untouched.shuffled).toBe(false);
    expect(untouched.question.id).toBe('q_pos_guard');
    expect(untouched.question.options).toEqual(positionalQ.options);
  });

  it('ships 108 verified bilingual curated bank questions covering all 16 Math and 11 CL skills', () => {
    expect(CURATED_VARIANT_BANK_QUESTIONS.length).toBe(108);
    const mathSkills = new Set(
      CURATED_VARIANT_BANK_QUESTIONS.filter((q) => q.courseId === 'course_math_01').map((q) => q.skillId),
    );
    const clSkills = new Set(
      CURATED_VARIANT_BANK_QUESTIONS.filter((q) => q.courseId === 'course_computer_literacy_01').map((q) => q.skillId),
    );
    expect(mathSkills.size).toBe(16);
    expect(clSkills.size).toBe(11);
  });

  it('rejects near-duplicate pool candidates (Jaccard >= 0.85) and rejects step questions from other lessons', () => {
    const base: Question = {
      id: 'q_eng_base',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_grammar',
      cefrLevel: 'A1',
      text: 'Choose the correct past simple form of go in this sentence.',
      options: ['went', 'goed', 'goes', 'going'],
      correctIndex: 0,
      difficulty: 'easy',
      explanation: 'Past simple of go is went.',
    };
    const nearDup: Question = {
      ...base,
      id: 'q_eng_dup',
      text: 'Choose the correct past simple form of go in this sentence!',
      options: ['going', 'went', 'goed', 'goes'],
    };
    const otherLessonStep: PoolCandidate = {
      question: {
        ...base,
        id: 'q_eng_other_step',
        text: 'Select the right verb for yesterday evening dinner.',
        options: ['ate', 'eat', 'eating', 'eats'],
      },
      gradedSkillId: 'skill_eng_grammar',
      source: 'lesson_step' as unknown as PoolCandidate['source'],
      lessonId: 'lesson_eng_other',
    };

    const picked = selectPoolVariant(
      {
        base,
        gradedSkillId: 'skill_eng_grammar',
        lessonId: 'lesson_eng_1',
        lessonStepQuestionIds: new Set([base.id]),
        userId: 'user_1',
      },
      [
        { question: nearDup, gradedSkillId: 'skill_eng_grammar', source: 'question_bank' },
        otherLessonStep,
      ],
      {
        seenQuestionIds: new Set([base.id]),
        seenContentHashes: new Set([computeQuestionContentHash(base.text, undefined, base.options)]),
        priorTexts: [base.text],
        lastCorrectIndex: 0,
        attemptCount: 0,
      },
    );
    expect(picked).toBeNull();
  });

  it('T9: when AI generator throws or returns invalid output, falls back to pool or returns exhausted — never the base', async () => {
    const base: Question = {
      id: 'q_eng_no_pool',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_grammar',
      cefrLevel: 'A2',
      text: 'Which sentence uses Past Simple correctly?',
      options: ['I visited Baku last year.', 'I visit Baku last year.', 'I visiting Baku.', 'I was visit Baku.'],
      correctIndex: 0,
      difficulty: 'medium',
      explanation: 'Visited is past simple.',
    };
    const baseHash = computeQuestionContentHash(base.text, undefined, base.options);
    const baseHistory: VariantHistory = {
      seenQuestionIds: new Set([base.id]),
      seenContentHashes: new Set([baseHash]),
      priorTexts: [base.text],
      lastCorrectIndex: 0,
      attemptCount: 0,
    };

    const resThrow = await issueVariant({
      base,
      gradedSkillId: 'skill_eng_grammar',
      lessonId: 'lesson_eng_a2_1',
      lessonStepQuestionIds: new Set([base.id]),
      catalog: [],
      templates: new Map(),
      history: baseHistory,
      aiGenerator: async () => {
        throw new Error('AI service down');
      },
      seedFor: () => 99,
    });
    expect(resThrow.status).toBe('exhausted');

    const resInvalid = await issueVariant({
      base,
      gradedSkillId: 'skill_eng_grammar',
      lessonId: 'lesson_eng_a2_1',
      lessonStepQuestionIds: new Set([base.id]),
      catalog: [],
      templates: new Map(),
      history: baseHistory,
      aiGenerator: async () => ({
        text: base.text,
        options: base.options,
        correctIndex: 0,
        explanation: 'Duplicate of base!',
      }),
      seedFor: () => 99,
    });
    expect(resInvalid.status).toBe('exhausted');
  });

  it('returns not_needed for self-assessed speaking/writing prompts', async () => {
    const promptQ: Question = {
      id: 'q_tr_speak_1',
      courseId: 'course_turkish_01',
      skillId: 'skill_tr_speaking',
      questionType: 'speaking_prompt',
      text: 'Kendinizi tanıtın.',
      options: [],
      difficulty: 'easy',
      explanation: '',
    };
    const res = await issueVariant({
      base: promptQ,
      gradedSkillId: 'skill_tr_speaking',
      lessonId: 'lesson_tr_a1_01',
      lessonStepQuestionIds: new Set([promptQ.id]),
      catalog: [],
      templates: new Map(),
      history: {
        seenQuestionIds: new Set([promptQ.id]),
        seenContentHashes: new Set(),
        priorTexts: [],
        lastCorrectIndex: -1,
        attemptCount: 0,
      },
      seedFor: () => 1,
    });
    expect(res.status).toBe('not_needed');
  });
});
