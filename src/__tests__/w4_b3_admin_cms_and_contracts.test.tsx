// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockBackend = vi.hoisted(() => ({
  configured: false,
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  requests: [] as Array<{ url: string; method: string; body: unknown }>,
  fetchHandler: null as null | ((url: string, method: string, body: unknown) => Promise<Response>),
}));

vi.mock('@/core/config/supabase', async () => {
  const { createClient } = await vi.importActual<typeof import('@supabase/supabase-js')>('@supabase/supabase-js');
  const client = createClient('http://127.0.0.1:54321', 'w4b3-admin-test-key', {
    global: {
      fetch: async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
        const body = init?.body ?? null;
        mockBackend.requests.push({ url, method, body });
        if (mockBackend.fetchHandler) {
          return mockBackend.fetchHandler(url, method, body);
        }
        return Response.json([]);
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    get isSupabaseConfigured() {
      return mockBackend.configured;
    },
    supabase: client,
  };
});

import type { UserResponse } from '@supabase/supabase-js';
import { supabase } from '@/core/config/supabase';
import { adminContentService, clearAdminDemoStores } from '@/data/services/AdminContentService';
import { mapLearnerLesson } from '@/data/repositories/SupabaseLessonRepository';
import { AdminDashboardView } from '@/features/admin/AdminDashboardView';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { usePreferences } from '@/core/preferences/preferences';
import type { LessonStep } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';

const validStep: LessonStep = {
  id: 'step_w4b3_1',
  stepNumber: 1,
  type: 'concept',
  title: 'Chiziqli funksiya grafigi',
  content: 'y = kx + b tenglama koordinata tekisligida to‘g‘ri chiziqni ifodalaydi.',
};

const validInteractiveStep: LessonStep = {
  id: 'step_w4b3_2',
  stepNumber: 2,
  type: 'interactive_question',
  title: 'Amaliy tekshiruv',
  content: 'Koeffitsiyent qiymatini aniqlang.',
  interactiveQuestion: {
    id: 'q_step_w4b3_2',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    text: 'y = 3x - 2 funksiyaning burchak koeffitsiyenti k nechiga teng?',
    options: ['3', '-2', '1', '0'],
    correctIndex: 0,
    difficulty: 'easy',
    explanation: 'y = kx + b ko‘rinishida x oldidagi koeffitsiyent k = 3.',
  },
};

const validReinforcement: Question = {
  id: 'q_reinf_w4b3_1',
  courseId: 'course_math_01',
  skillId: 'skill_math_functions',
  text: 'y = -2x + 5 funksiya grafigi Oy o‘qini qaysi nuqtada kesadi?',
  options: ['(0, 5)', '(5, 0)', '(0, -2)', '(-2, 0)'],
  correctIndex: 0,
  difficulty: 'medium',
  explanation: 'x = 0 qo‘yilganda y = 5 bo‘ladi, demak (0, 5) nuqtada kesadi.',
};

describe('W4-B3 FIX-P2-03: Admin CMS Schema Validation & Structured Lesson Editor', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mockBackend.configured = false;
    mockBackend.rpcCalls = [];
    mockBackend.requests = [];
    mockBackend.fetchHandler = null;
    setDemoRuntimeActive(true);
    clearAdminDemoStores();
    await usePreferences.getState().setLanguage('uz', false);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setDemoRuntimeActive(false);
    clearAdminDemoStores();
  });

  describe('AdminContentService.saveLesson validation', () => {
    it('rejects saveLesson when steps is undefined or omitted instead of injecting dummy placeholders', async () => {
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_missing_steps',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Qadamsiz dars',
          summary: 'Test',
          estimatedMinutes: 15,
          isPublished: true,
        }),
      ).rejects.toThrow();
    });

    it('rejects dummy placeholder step content and dummy self-report reinforcement questions', async () => {
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_dummy_step',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Dummy qadamli dars',
          steps: [
            {
              id: 'step_dummy_1',
              stepNumber: 1,
              type: 'concept',
              title: 'Asosiy tushuncha',
              content: 'Darsning nazariy qismi...',
            },
          ],
          reinforcementExercise: validReinforcement,
          isPublished: true,
        }),
      ).rejects.toThrow();

      await expect(
        adminContentService.saveLesson({
          id: 'lesson_dummy_reinf',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Dummy savolli dars',
          steps: [validStep],
          reinforcementExercise: {
            id: 'q_dummy_reinf',
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            text: 'Mavzuni to‘liq o‘zlashtirdingizmi?',
            options: ['Ha, to‘liq', 'Qisman', 'Yana takrorlash kerak', 'Boshqatdan'],
            correctIndex: 0,
            difficulty: 'medium',
            explanation: 'Mustahkamlash savoli',
          },
          isPublished: true,
        }),
      ).rejects.toThrow();
    });

    it('rejects invalid step types, empty step fields, empty steps on published lessons, and invalid reinforcementExercise', async () => {
      // Invalid step type
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_bad_type',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Noto‘g‘ri qadam turi',
          steps: [
            {
              id: 'step_bad_type',
              stepNumber: 1,
              type: 'theory' as never,
              title: 'Nazariya',
              content: 'Haqiqiy matn',
            },
          ],
          reinforcementExercise: validReinforcement,
          isPublished: true,
        }),
      ).rejects.toThrow();

      // Empty steps when published
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_empty_published',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Bo‘sh nashr darsi',
          steps: [],
          reinforcementExercise: validReinforcement,
          isPublished: true,
        }),
      ).rejects.toThrow();

      // interactive_question step missing interactiveQuestion
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_missing_iq',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Savolsiz interaktiv qadam',
          steps: [
            {
              id: 'step_iq_missing',
              stepNumber: 1,
              type: 'interactive_question',
              title: 'Savol',
              content: 'Matn',
            },
          ],
          reinforcementExercise: validReinforcement,
          isPublished: true,
        }),
      ).rejects.toThrow();

      // Empty step title/content
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_empty_step_fields',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Bo‘sh maydonli dars',
          steps: [
            {
              id: 'step_empty_1',
              stepNumber: 1,
              type: 'concept',
              title: '   ',
              content: '',
            },
          ],
          reinforcementExercise: validReinforcement,
          isPublished: true,
        }),
      ).rejects.toThrow();

      // Published lesson missing reinforcementExercise
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_missing_reinf',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Sinov savolisiz dars',
          steps: [validStep],
          reinforcementExercise: null,
          isPublished: true,
        }),
      ).rejects.toThrow();

      // Invalid reinforcementExercise (only 1 option / out-of-range correctIndex)
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_bad_reinf_opts',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Noto‘g‘ri variantli dars',
          steps: [validStep],
          reinforcementExercise: {
            ...validReinforcement,
            options: ['Faqat bitta'],
            correctIndex: 0,
          },
          isPublished: true,
        }),
      ).rejects.toThrow();

      await expect(
        adminContentService.saveLesson({
          id: 'lesson_bad_reinf_idx',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Indeksi xato dars',
          steps: [validStep],
          reinforcementExercise: {
            ...validReinforcement,
            correctIndex: 5,
          },
          isPublished: true,
        }),
      ).rejects.toThrow();
    });

    it('saves a valid structured lesson and preserves unpublished draft metadata rename with steps: []', async () => {
      const saved = await adminContentService.saveLesson({
        id: 'lesson_valid_structured',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        title: 'Chiziqli funksiyalar',
        summary: 'burchak koeffitsiyent va kesishish nuqtasi',
        estimatedMinutes: 15,
        steps: [validStep, validInteractiveStep],
        reinforcementExercise: validReinforcement,
        isPublished: true,
      });

      expect(saved.steps).toHaveLength(2);
      expect(saved.reinforcementExercise?.text).toBe(validReinforcement.text);

      // Unpublished draft rename preserving explicit steps: [] and reinforcementExercise: null
      const draftSaved = await adminContentService.saveLesson({
        id: 'lesson_draft_rename',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        title: 'Qoralama qayta nomlandi',
        summary: 'Draft summary',
        steps: [],
        reinforcementExercise: null,
        isPublished: false,
      });
      expect(draftSaved.title).toBe('Qoralama qayta nomlandi');
      expect(draftSaved.steps).toEqual([]);
      expect(draftSaved.reinforcementExercise).toBeNull();
    });

    it('enforces requireAdminSession() via supabase.auth.getUser() before payload validation in live saveLesson', async () => {
      mockBackend.configured = true;
      setDemoRuntimeActive(false);
      const getUserSpy = vi.spyOn(supabase.auth, 'getUser').mockResolvedValue(
        // Defensive branch: neither a user nor an AuthError (outside supabase-js's declared
        // UserResponse union), so the cast is confined to this deliberate edge case.
        { data: { user: null }, error: null } as unknown as UserResponse,
      );

      await expect(
        adminContentService.saveLesson({
          id: 'l_unauth',
          title: 'Incomplete payload',
        }),
      ).rejects.toThrow('Autentifikatsiyadan o‘tilmagan.');

      expect(getUserSpy).toHaveBeenCalledTimes(1);
      expect(mockBackend.requests).toHaveLength(0);
    });

    it('rejects unknown questionType values like "bogus" against the QuestionType union', async () => {
      await expect(
        adminContentService.saveLesson({
          id: 'lesson_bogus_qtype_reinf',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Noto‘g‘ri savol turi',
          steps: [validStep],
          reinforcementExercise: {
            ...validReinforcement,
            questionType: 'bogus' as never,
          },
          isPublished: true,
        }),
      ).rejects.toThrow();

      await expect(
        adminContentService.saveLesson({
          id: 'lesson_bogus_qtype_step',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Noto‘g‘ri qadam savol turi',
          steps: [
            {
              ...validInteractiveStep,
              interactiveQuestion: {
                ...validInteractiveStep.interactiveQuestion!,
                questionType: 'true_false' as never,
              },
            },
          ],
          reinforcementExercise: validReinforcement,
          isPublished: true,
        }),
      ).rejects.toThrow();
    });

    it('rejects toggleLessonPublish(..., true) on empty drafts in both Demo and live Supabase modes', async () => {
      await adminContentService.saveLesson({
        id: 'lesson_empty_draft_pub',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        title: 'Bo‘sh qoralama',
        steps: [],
        reinforcementExercise: null,
        isPublished: false,
      });

      await expect(adminContentService.toggleLessonPublish('lesson_empty_draft_pub', true)).rejects.toThrow();
      const demoLessons = await adminContentService.getLessons('course_math_01');
      expect(demoLessons.rows.find((l) => l.id === 'lesson_empty_draft_pub')?.isPublished).toBe(false);

      // Live Supabase mode: must fetch from admin_lessons, validate, and block PATCH to lessons
      mockBackend.configured = true;
      setDemoRuntimeActive(false);
      vi.spyOn(supabase.auth, 'getUser').mockResolvedValue({
        data: { user: { id: 'admin-1' } as never },
        error: null,
      });
      mockBackend.fetchHandler = async (urlStr) => {
        const url = new URL(urlStr);
        if (url.pathname === '/rest/v1/admin_lessons') {
          return Response.json({
            id: 'lesson_empty_live',
            course_id: 'course_math_01',
            skill_id: 'skill_math_functions',
            title: 'Live empty draft',
            estimated_minutes: 15,
            summary: '',
            steps: [],
            reinforcement_exercise: null,
            is_archived: false,
          });
        }
        return Response.json([]);
      };

      await expect(adminContentService.toggleLessonPublish('lesson_empty_live', true)).rejects.toThrow();
      expect(mockBackend.requests.some((r) => r.url.includes('/rest/v1/lessons') && r.method === 'PATCH')).toBe(false);
    });
  });

  describe('SupabaseLessonRepository.sanitizeSteps step type preservation', () => {
    it('preserves all valid LessonStepType values including concept and flashcard alongside legacy types', () => {
      const mapped = mapLearnerLesson({
        id: 'lesson_step_types_test',
        course_id: 'course_eng_01',
        skill_id: 'skill_eng_vocab',
        title: 'Step Types Contract',
        steps: [
          { id: 's1', stepNumber: 1, type: 'concept', title: 'Concept', content: 'Concept body' },
          { id: 's2', stepNumber: 2, type: 'formula', title: 'Formula', content: 'Formula body' },
          { id: 's3', stepNumber: 3, type: 'visual_example', title: 'Visual', content: 'Visual body' },
          { id: 's4', stepNumber: 4, type: 'audio_simulation', title: 'Audio', content: 'Audio body' },
          { id: 's5', stepNumber: 5, type: 'flashcard', title: 'Flashcard', content: 'Card body' },
          {
            id: 's6',
            stepNumber: 6,
            type: 'interactive_question',
            title: 'Question',
            content: 'Question body',
            interactive_question: {
              id: 'q_s6',
              text: 'Choose A',
              options: ['A', 'B'],
              difficulty: 'easy',
            },
          },
          { id: 's7', stepNumber: 7, type: 'theory', title: 'Legacy Theory', content: 'Theory body' },
          { id: 's8', stepNumber: 8, type: 'summary', title: 'Legacy Summary', content: 'Summary body' },
          { id: 's9', stepNumber: 9, type: 'flashcard_drill', title: 'Legacy Drill', content: 'Drill body' },
        ],
        reinforcement_exercise: {
          id: 'q_reinf_types',
          text: 'Reinf?',
          options: ['Yes', 'No'],
          difficulty: 'easy',
        },
      });

      expect(mapped.steps.map((s) => s.type)).toEqual([
        'concept',
        'formula',
        'visual_example',
        'audio_simulation',
        'flashcard',
        'interactive_question',
        'theory',
        'summary',
        'flashcard_drill',
      ]);
    });
  });

  describe('AdminDashboardView structured Lesson Modal', () => {
    it('renders structured step & reinforcement editors without dummy prefills, blocks invalid submits, and populates real details on edit', async () => {
      const saveSpy = vi.spyOn(adminContentService, 'saveLesson');
      await adminContentService.getCourses();

      render(<AdminDashboardView />);

      // Switch to Lessons tab
      fireEvent.click(await screen.findByRole('button', { name: /Darslar/i }));

      // Open Add Lesson modal
      fireEvent.click(await screen.findByRole('button', { name: /Dars Qo‘shish/i }));

      // Must NOT prefill dummy placeholders
      expect(screen.queryByDisplayValue(/Darsning nazariy qismi/i)).not.toBeInTheDocument();
      expect(screen.queryByDisplayValue(/Mavzuni to‘liq o‘zlashtirdingizmi/i)).not.toBeInTheDocument();

      // Structured step & reinforcement inputs must exist
      const stepTitleInput = screen.getByLabelText(/1-qadam sarlavhasi/i) as HTMLInputElement;
      const stepContentInput = screen.getByLabelText(/1-qadam matni/i) as HTMLTextAreaElement;
      const reinfTextInput = screen.getByLabelText(/Mustahkamlash savoli matni/i) as HTMLTextAreaElement;
      expect(stepTitleInput.value).toBe('');
      expect(stepContentInput.value).toBe('');
      expect(reinfTextInput.value).toBe('');

      // Fill title & skill, leave dummy step content -> submitting must surface alert and keep modal open
      const titleInput = screen.getByLabelText(/Dars Sarlavhasi/i);
      const skillSelect = screen.getByLabelText(/Ko‘nikma/i) as HTMLSelectElement;
      await waitFor(() => {
        expect(skillSelect.querySelector('option[value="skill_math_functions"]')).not.toBeNull();
      });
      fireEvent.change(skillSelect, { target: { value: 'skill_math_functions' } });
      fireEvent.change(titleInput, { target: { value: 'Yangi Haqiqiy Dars' } });
      fireEvent.change(stepTitleInput, { target: { value: 'Asosiy tushuncha' } });
      fireEvent.change(stepContentInput, { target: { value: 'Darsning nazariy qismi...' } });

      fireEvent.click(screen.getByRole('button', { name: /Darsni Saqlash/i }));

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });

      // Now fill real structured content & valid reinforcement exercise
      fireEvent.change(stepTitleInput, { target: { value: validStep.title } });
      fireEvent.change(stepContentInput, { target: { value: validStep.content } });
      fireEvent.change(reinfTextInput, { target: { value: validReinforcement.text } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash varianti 1/i), { target: { value: validReinforcement.options[0] } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash varianti 2/i), { target: { value: validReinforcement.options[1] } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash varianti 3/i), { target: { value: validReinforcement.options[2] } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash varianti 4/i), { target: { value: validReinforcement.options[3] } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash tushuntirishi/i), { target: { value: validReinforcement.explanation } });

      fireEvent.click(screen.getByRole('button', { name: /Darsni Saqlash/i }));

      await waitFor(() => {
        expect(saveSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Yangi Haqiqiy Dars',
            skillId: 'skill_math_functions',
            steps: expect.arrayContaining([
              expect.objectContaining({
                type: 'concept',
                title: validStep.title,
                content: validStep.content,
              }),
            ]),
            reinforcementExercise: expect.objectContaining({
              text: validReinforcement.text,
              options: validReinforcement.options,
              correctIndex: 0,
            }),
          }),
        );
      });

      // Modal closes and new lesson card appears; editing it populates real loaded steps & reinforcement
      await waitFor(() => {
        expect(screen.queryByLabelText(/1-qadam sarlavhasi/i)).not.toBeInTheDocument();
      });
      await screen.findByText('Yangi Haqiqiy Dars');

      const editButtons = await screen.findAllByRole('button', { name: /Tahrirlash/i });
      fireEvent.click(editButtons[0]);

      const loadedStepTitle = (await screen.findByLabelText(/1-qadam sarlavhasi/i)) as HTMLInputElement;
      const loadedReinfText = screen.getByLabelText(/Mustahkamlash savoli matni/i) as HTMLTextAreaElement;
      expect(loadedStepTitle.value).toBe(validStep.title);
      expect(loadedReinfText.value).toBe(validReinforcement.text);
    }, 30_000);

    it('clears orphaned interactiveQuestion when toggling step type concept -> interactive_question -> concept so saving succeeds', async () => {
      const saveSpy = vi.spyOn(adminContentService, 'saveLesson');
      await adminContentService.getCourses();

      render(<AdminDashboardView />);

      fireEvent.click(await screen.findByRole('button', { name: /Darslar/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Dars Qo‘shish/i }));

      const skillSelect = screen.getByLabelText(/Ko‘nikma/i) as HTMLSelectElement;
      await waitFor(() => {
        expect(skillSelect.querySelector('option[value="skill_math_functions"]')).not.toBeNull();
      });
      fireEvent.change(skillSelect, { target: { value: 'skill_math_functions' } });
      fireEvent.change(screen.getByLabelText(/Dars Sarlavhasi/i), { target: { value: 'Qadam turi almashgan dars' } });

      const stepTypeSelect = screen.getByLabelText(/1-qadam turi/i) as HTMLSelectElement;
      expect(stepTypeSelect.value).toBe('concept');

      // Toggle concept -> interactive_question -> concept without filling the temporary question
      fireEvent.change(stepTypeSelect, { target: { value: 'interactive_question' } });
      expect(screen.getByLabelText(/1-qadam savoli/i)).toBeInTheDocument();

      fireEvent.change(stepTypeSelect, { target: { value: 'concept' } });
      expect(screen.queryByLabelText(/1-qadam savoli/i)).not.toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/1-qadam sarlavhasi/i), { target: { value: validStep.title } });
      fireEvent.change(screen.getByLabelText(/1-qadam matni/i), { target: { value: validStep.content } });

      fireEvent.change(screen.getByLabelText(/Mustahkamlash savoli matni/i), { target: { value: validReinforcement.text } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash varianti 1/i), { target: { value: validReinforcement.options[0] } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash varianti 2/i), { target: { value: validReinforcement.options[1] } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash varianti 3/i), { target: { value: validReinforcement.options[2] } });
      fireEvent.change(screen.getByLabelText(/Mustahkamlash varianti 4/i), { target: { value: validReinforcement.options[3] } });

      fireEvent.click(screen.getByRole('button', { name: /Darsni Saqlash/i }));

      await waitFor(() => {
        expect(saveSpy).toHaveBeenCalledTimes(1);
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(saveSpy.mock.calls[0][0].steps?.[0]).toMatchObject({
        type: 'concept',
        title: validStep.title,
      });
      expect(saveSpy.mock.calls[0][0].steps?.[0].interactiveQuestion).toBeUndefined();
    }, 30_000);

    it('renders non-MCQ lesson questions safely without throwing when options are omitted', async () => {
      await adminContentService.saveLesson({
        id: 'lesson_non_mcq_edit',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        title: 'Non-MCQ Edit Safety',
        summary: 'Text input step and reinforcement',
        steps: [
          {
            id: 'step_non_mcq_1',
            stepNumber: 1,
            type: 'interactive_question',
            title: 'Yozma javob',
            content: 'Javobni yozing',
            interactiveQuestion: {
              id: 'q_step_text_1',
              courseId: 'course_math_01',
              skillId: 'skill_math_functions',
              questionType: 'text_input',
              text: '2 + 3 nechiga teng?',
              acceptedAnswers: ['5'],
              options: undefined as unknown as string[],
              difficulty: 'easy',
              explanation: '2 + 3 = 5',
            },
          },
        ],
        reinforcementExercise: {
          id: 'q_reinf_text_1',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          questionType: 'fill_blank',
          text: 'To‘ldiring: 4 + ___ = 9',
          acceptedAnswers: ['5'],
          options: undefined as unknown as string[],
          difficulty: 'easy',
          explanation: '9 - 4 = 5',
        },
        isPublished: true,
      });

      await adminContentService.getCourses();
      render(<AdminDashboardView />);

      fireEvent.click(await screen.findByRole('button', { name: /Darslar/i }));
      await screen.findByText('Non-MCQ Edit Safety');

      const editButtons = await screen.findAllByRole('button', { name: /Tahrirlash/i });
      fireEvent.click(editButtons[0]);

      const loadedStepQ = (await screen.findByLabelText(/1-qadam savoli/i)) as HTMLInputElement;
      expect(loadedStepQ.value).toBe('2 + 3 nechiga teng?');
      expect((screen.getByLabelText(/Mustahkamlash savoli matni/i) as HTMLTextAreaElement).value).toBe('To‘ldiring: 4 + ___ = 9');
      expect(screen.getAllByText(/text_input|fill_blank/i).length).toBeGreaterThanOrEqual(2);
    }, 30_000);
  });
});
