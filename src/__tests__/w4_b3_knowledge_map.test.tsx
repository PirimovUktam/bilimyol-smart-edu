// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { loadRussian } from '@/core/locales/messages';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import type { Course } from '@/domain/entities/Course';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { LearningPath } from '@/domain/entities/LearningPathNode';
import type { Skill } from '@/domain/entities/Skill';
import { KnowledgeMapView } from '@/features/knowledge-map/KnowledgeMapView';

const engCourse: Course = {
  id: 'course_eng_01',
  title: 'Ingliz tili',
  subject: 'english',
  description: 'CEFR English',
  iconName: 'Languages',
  primaryColor: '#4F46E5',
  secondaryColor: '#818CF8',
  skills: ['skill_eng_grammar', 'skill_eng_vocab'],
  lessons: ['l1', 'l2', 'l3', 'l4'],
  isActive: true,
};

const engSkills: Skill[] = [
  {
    id: 'skill_eng_grammar',
    courseId: 'course_eng_01',
    name: 'Grammatika',
    nameRu: 'Грамматика',
    code: 'ENG_GRAM',
    description: 'Zamonlar va gap tuzilishi',
    order: 1,
    iconName: 'BookOpen',
  },
  {
    id: 'skill_eng_vocab',
    courseId: 'course_eng_01',
    name: 'Lug‘at boyligi',
    nameRu: 'Словарный запас',
    code: 'ENG_VOCAB',
    description: 'Kundalik so‘zlar',
    order: 2,
    iconName: 'Sparkles',
  },
];

const makeProfile = (): LearnerProfile => ({
  id: 'learner_w4b3_km',
  name: 'Aziz',
  selectedCourseId: 'course_eng_01',
  goal: 'mastery',
  dailyMinutes: 15,
  initialLevel: 'beginner',
  xp: 50,
  streakDays: 1,
  lastActiveDate: '2026-11-30',
  scoresByCourse: {
    course_eng_01: {
      skill_eng_grammar: {
        skillId: 'skill_eng_grammar',
        courseId: 'course_eng_01',
        score: 72,
        lastUpdated: 1000,
        masteryLevel: 'mastered',
        attemptCount: 3,
        confidence: 'medium',
      },
      skill_eng_vocab: {
        skillId: 'skill_eng_vocab',
        courseId: 'course_eng_01',
        score: 40,
        lastUpdated: 1000,
        masteryLevel: 'developing',
        attemptCount: 2,
        confidence: 'low',
      },
    },
  },
  completedLessonIds: ['l1'],
  completedNodeIds: ['node_eng_a1_grammar'],
  completedReinforcementIds: [],
  createdAt: 1000,
});

const makeMultiNodeRoadmap = (statuses: {
  n1: 'completed' | 'available' | 'locked';
  n2: 'completed' | 'available' | 'locked';
  n3: 'completed' | 'available' | 'locked';
  activeNodeId?: string;
}): LearningPath => ({
  id: 'roadmap_course_eng_01',
  courseId: 'course_eng_01',
  title: 'English CEFR Path',
  activeNodeId: statuses.activeNodeId ?? 'node_eng_a2_grammar',
  updatedAt: 1000,
  nodes: [
    {
      id: 'node_eng_a1_grammar',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_grammar',
      title: 'A1 To be',
      description: 'A1 grammar',
      prerequisites: [],
      requiredScore: 60,
      status: statuses.n1,
      isReinforcement: false,
      estimatedMinutes: 10,
      order: 1,
    },
    {
      id: 'node_eng_a2_grammar',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_grammar',
      title: 'A2 Past Simple',
      description: 'A2 grammar',
      prerequisites: ['node_eng_a1_grammar', 'node_eng_a1_vocab'],
      requiredScore: 70,
      status: statuses.n2,
      isReinforcement: false,
      estimatedMinutes: 12,
      order: 2,
    },
    {
      id: 'node_eng_b1_grammar',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_grammar',
      title: 'B1 Conditionals',
      description: 'B1 grammar',
      prerequisites: ['node_eng_a2_grammar'],
      requiredScore: 75,
      status: statuses.n3,
      isReinforcement: false,
      estimatedMinutes: 15,
      order: 3,
    },
    {
      id: 'reinf_node_eng_a2_grammar',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_grammar',
      title: 'Reinforce Grammar',
      description: 'Reinforcement node should not count toward ratio',
      prerequisites: [],
      requiredScore: 70,
      status: 'available',
      isReinforcement: true,
      estimatedMinutes: 5,
      order: 4,
    },
    {
      id: 'node_eng_a1_vocab',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      title: 'A1 Greetings',
      description: 'A1 vocab',
      prerequisites: [],
      requiredScore: 60,
      status: 'locked',
      isReinforcement: false,
      estimatedMinutes: 10,
      order: 5,
    },
  ],
});

describe('W4-B3 Knowledge Map Multi-Node Skill Binding (FIX-P2-12)', () => {
  beforeEach(() => {
    setDemoRuntimeActive(true);
    usePreferences.setState({ language: 'uz', theme: 'light' });
    vi.spyOn(useRoadmapStore.getState(), 'loadRoadmap').mockResolvedValue();
    useCourseStore.setState({
      courses: [engCourse],
      activeCourse: engCourse,
      activeCourseSkills: engSkills,
      isLoading: false,
    });
    useLearnerStore.setState({
      profile: makeProfile(),
      isLoading: false,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setDemoRuntimeActive(false);
    useCourseStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
  });

  it('aggregates all non-reinforcement nodes per skillId instead of binding only to the first A1 node', async () => {
    useRoadmapStore.setState({
      roadmap: makeMultiNodeRoadmap({
        n1: 'completed',
        n2: 'available',
        n3: 'locked',
        activeNodeId: 'node_eng_a2_grammar',
      }),
      isLoading: false,
      error: null,
    });

    const { rerender } = render(
      <KnowledgeMapView
        onProceedToRoadmap={vi.fn()}
        onStartPlacement={vi.fn()}
        onChooseCourse={vi.fn()}
      />,
    );

    const grammarCard = screen.getByText('Grammatika').closest('li')!;
    // 1 of 3 non-reinforcement nodes completed -> NOT completed yet, shows 1/3 ratio and active status
    expect(grammarCard.textContent).toContain('1/3 mavzu');
    expect(grammarCard.textContent).toContain('Joriy mavzu');
    expect(grammarCard.textContent).not.toContain('Yakunlangan');
    // Self-skill prerequisite ('A1 To be') must not confuse internal A1->A2->B1 progression,
    // while cross-skill prerequisite ('A1 Greetings') is still preserved
    expect(grammarCard.textContent).not.toContain('A1 To be');
    expect(grammarCard.textContent).toContain('A1 Greetings');

    // Russian localization check
    await loadRussian();
    act(() => {
      usePreferences.setState({ language: 'ru', theme: 'light' });
    });
    rerender(
      <KnowledgeMapView
        onProceedToRoadmap={vi.fn()}
        onStartPlacement={vi.fn()}
        onChooseCourse={vi.fn()}
      />,
    );
    expect(screen.getByText('Грамматика').closest('li')?.textContent).toContain('1/3 тем');

    // When all 3 nodes are completed, card transitions to completed with 3/3 ratio
    act(() => {
      usePreferences.setState({ language: 'uz', theme: 'light' });
      useRoadmapStore.setState({
        roadmap: makeMultiNodeRoadmap({
          n1: 'completed',
          n2: 'completed',
          n3: 'completed',
          activeNodeId: '',
        }),
      });
    });
    rerender(
      <KnowledgeMapView
        onProceedToRoadmap={vi.fn()}
        onStartPlacement={vi.fn()}
        onChooseCourse={vi.fn()}
      />,
    );
    const completedCard = screen.getByText('Grammatika').closest('li')!;
    expect(completedCard.textContent).toContain('3/3 mavzu');
    expect(completedCard.textContent).toContain('Yakunlangan');

    // When all 3 nodes are locked, card shows 0/3 ratio and locked badge
    act(() => {
      useRoadmapStore.setState({
        roadmap: makeMultiNodeRoadmap({
          n1: 'locked',
          n2: 'locked',
          n3: 'locked',
          activeNodeId: '',
        }),
      });
    });
    rerender(
      <KnowledgeMapView
        onProceedToRoadmap={vi.fn()}
        onStartPlacement={vi.fn()}
        onChooseCourse={vi.fn()}
      />,
    );
    const lockedCard = screen.getByText('Grammatika').closest('li')!;
    expect(lockedCard.textContent).toContain('0/3 mavzu');
    expect(lockedCard.textContent).toContain('Qulflangan');
  });
});
