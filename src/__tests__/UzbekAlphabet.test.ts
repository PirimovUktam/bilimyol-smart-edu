import { describe, expect, it } from 'vitest';
import { uz } from '@/core/locales/messages';
import { normalizeUzbekData, updatedCourseText, updatedUzbekSpelling } from '@/core/locales/uzbekAlphabet';
import { isAnswerRevealRequest } from '@/data/datasources/demoAiResponses';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { mapLearnerLesson } from '@/data/repositories/SupabaseLessonRepository';
import { matchesAcceptedAnswer } from '@/domain/entities/Question';

describe('updated Uzbek alphabet', () => {
  it('renders authored Uzbek copy in the new alphabet with zero legacy apostrophe/caron leaks', () => {
    expect(uz.admin.description).toBe('Öquv dasturlari, fanlar, darsliklar va test savollari boşqaruvi');
    const allStrings: string[] = [];
    const walk = (node: unknown) => {
      if (typeof node === 'string') { allStrings.push(node); return; }
      if (node && typeof node === 'object') Object.values(node).forEach(walk);
    };
    walk(uz);
    const leaks = allStrings.filter((s) => /[oOgG][‘ʻ]|BilimYo[‘ʻ']l|[šŠčČ]/.test(s));
    expect(leaks).toEqual([]);
  });

  it('normalizes nested structures and dynamic question variants while protecting tech/scientific terms', () => {
    expect(updatedUzbekSpelling('Rasch kalibrlash, Chatbot, Asia/Tashkent va šartli čegara')).toBe(
      'Rasch kalibrlaş, Chatbot, Asia/Tashkent va şartli çegara',
    );
    const normalized = normalizeUzbekData({
      title: 'O‘lchash',
      titleRu: 'Измерение',
      mistakeFeedbackByOption: {
        'O‘ng tomon': { uz: 'Noto‘g‘ri yo‘nalish', ru: 'Неверное направление' },
      },
    }, 'course_physics_01');
    expect(normalized.title).toBe('Ölçaş');
    expect(normalized.titleRu).toBe('Измерение');
    expect(normalized.mistakeFeedbackByOption['Öng tomon']).toEqual({
      uz: 'Notöğri yönaliş',
      ru: 'Неверное направление',
    });
  });

  it('normalizes dynamic question variants served by InMemoryLearnerRepository', async () => {
    const repo = new InMemoryLearnerRepository();
    await repo.submitAnswerAttempt({
      lessonId: 'lesson_math_functions_01',
      questionId: 'q_math_func_01_lesson',
      selectedIndex: 0,
      selectedAnswer: '9',
    });
    const res = await repo.requestQuestionVariant(
      'lesson_math_functions_01',
      'q_math_func_01_lesson',
      'uz_alpha_check_1',
      { courseId: 'course_math_01' },
    );
    expect(res.status).toBe('issued');
    if (res.status !== 'issued') return;
    expect(res.question.text).not.toMatch(/[oOgG][‘ʻ]|[šŠčČ]|\b(bo‘lsa|nechaga|o‘rniga)\b/i);
  });

  it('presents existing math content with current spelling and stable answer indices', () => {
    const lesson = mapLearnerLesson({
      id: 'lesson_legacy', course_id: 'course_math_01', skill_id: 'skill_legacy',
      title: 'Qo‘shish', title_ru: 'Сложение',
      questions: [{ id: 'q_legacy', text: "To'g'ri javobni tanlang", options: ['Uch', 'Olti'] }],
      steps: [{ id: 'step_legacy', type: 'interactive_question', title: 'Savol' }],
    });
    expect(lesson.title).toBe('Qöşiş');
    expect(lesson.titleRu).toBe('Сложение');
    expect(lesson.reinforcementExercise).toMatchObject({
      id: 'q_legacy', text: 'Töğri javobni tanlang', options: ['Uç', 'Olti'],
    });
  });

  it('accepts both spellings for Uzbek answers and keeps English matching exact', () => {
    expect(matchesAcceptedAnswer(" Qoʻshish, to'g'ri! ", ['Qöşiş töğri'], 'uz')).toBe(true);
    expect(matchesAcceptedAnswer('çair', ['chair'])).toBe(false);
  });

  it('preserves English examples, code, and identifiers in legacy content', () => {
    expect(updatedCourseText('Birinchi shart: she finishes school.', 'course_eng_01'))
      .toBe('Birinçi şart: she finishes school.');
    expect(updatedUzbekSpelling('Bog‘ ichida `push()` va Isʼhoq')).toBe('Boğ içida `push()` va Isʼhoq');
  });

  it('converts Uzbek across physics, CL, and Turkish while protecting LaTeX, Windows labels, and Turkish words', () => {
    // Physics: converts Uzbek while preserving LaTeX & scientific names
    expect(
      updatedCourseText(
        'O‘lchash va kuch: $E_k = \\frac{1}{2}mv^2$, \\cosh x va Kirchhoff qonuni.',
        'course_physics_01',
      ),
    ).toBe('Ölçaş va kuç: $E_k = \\frac{1}{2}mv^2$, \\cosh x va Kirchhoff qonuni.');

    // Computer Literacy: converts Uzbek while preserving Windows/Office UI labels
    expect(
      updatedCourseText(
        'Shift, Control Panel, Share, Sheet, Shortcut, Chrome va Windows oynasini oching.',
        'course_computer_literacy_01',
      ),
    ).toBe('Shift, Control Panel, Share, Sheet, Shortcut, Chrome va Windows oynasini oçing.');

    // Turkish: converts Uzbek explanations while preserving Turkish words & proper-noun apostrophes
    expect(
      updatedCourseText(
        "İstanbul'da, Oslo'da çalışıyorum, teşekkürler!",
        'course_turkish_01',
      ),
    ).toBe("İstanbul'da, Oslo'da çalışıyorum, teşekkürler!");

    expect(
      updatedCourseText(
        "O‘zbek tilida «Oslo'da çalışıyorum» va «İstanbul'da teşekkürler» boshqacha qo‘llanadi.",
        'course_turkish_01',
      ),
    ).toBe("Özbek tilida «Oslo'da çalışıyorum» va «İstanbul'da teşekkürler» boşqaça qöllanadi.");

    // Turkish s+h words (tashih, nüsha, feshetmek) stay untouched
    expect(
      updatedCourseText('Matn tashih qilinib, yangi nüsha chop etildi.', 'course_turkish_01'),
    ).toBe('Matn tashih qilinib, yangi nüsha çop etildi.');
  });

  it('recognizes requests for the answer in both alphabets', () => {
    expect(isAnswerRevealRequest("To'g'ri yechimni ayt")).toBe(true);
    expect(isAnswerRevealRequest('Töğri yeçimni ayt')).toBe(true);
  });
});
