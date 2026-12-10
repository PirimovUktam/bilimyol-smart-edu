// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  askTutor: vi.fn(),
  explainMistake: vi.fn(),
}));

vi.mock('@/data/services/GeminiAITutorService', () => ({
  GeminiAIServiceError: class extends Error {
    messageKey: string;
    constructor(messageKey: string) {
      super(messageKey);
      this.messageKey = messageKey;
    }
  },
  GeminiAITutorService: class {
    askTutor = mocks.askTutor;
    explainMistake = mocks.explainMistake;
  },
}));

import { clearTutorHistory } from '@/core/runtime/tutorHistory';
import { TutorConversation } from '@/features/ai-tutor/YolchiAIChatView';
import { YolchiAIPanel } from '@/features/ai-tutor/YolchiAIPanel';

describe('W3-B1 Web AI Tutor UI Telemetry Display', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearTutorHistory();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
  });

  it('displays honest OpenCode provider/model status in YolchiAIChatView without hardcoding Gemini', async () => {
    mocks.askTutor.mockResolvedValueOnce({
      tutorName: 'Yo‘lchi AI',
      answer: 'OpenCode javobi: tenglamani tekshiring.',
      isAiGenerated: true,
      isDeterministicFallback: false,
      isFallback: false,
      provider: 'opencode',
      model: 'glm-5-free',
      status: 200,
      latencyMs: 310,
      errorCategory: 'none',
    });

    render(
      <TutorConversation
        conversation="u1/course_math_01"
        courseId="course_math_01"
        courseTitle="Matematika"
        isDemoMode={false}
      />,
    );

    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Tenglama qanday yechiladi?' } });
    fireEvent.submit(textarea.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText(/OpenCode javobi/)).toBeTruthy();
    });
    const statusBadge = screen.getByTestId('tutor-provider-status');
    expect(statusBadge.textContent).toMatch(/OpenCode/i);
    expect(statusBadge.textContent).toContain('glm-5-free');
    expect(statusBadge.textContent).not.toMatch(/Gemini/i);
  });

  it('displays honest fallback status in YolchiAIPanel when deterministic fallback responds', async () => {
    mocks.explainMistake.mockResolvedValueOnce({
      tutorName: 'Yo‘lchi AI',
      title: 'Tayyor tahlil',
      explanation: 'Variantni qayta tekshiring.',
      remediationStep: 'Qoidani o‘qing.',
      suggestedAction: 'Mashq qiling.',
      isDeterministicFallback: true,
      isFallback: true,
      provider: 'deterministic-fallback',
      model: 'deterministic-fallback',
      status: 200,
      latencyMs: 0,
      errorCategory: 'upstream_5xx',
    });

    render(
      <YolchiAIPanel
        question={{
          id: 'q1',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          text: '2+2?',
          options: ['3', '4'],
          difficulty: 'easy',
          explanation: '',
        }}
        answer={{
          isCorrect: false,
          selectedOption: '3',
          correctOption: '4',
        }}
        onProceedToReinforcement={() => {}}
        onClose={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Tayyor tahlil')).toBeTruthy();
    });
    const meta = screen.getByTestId('panel-provider-status');
    expect(meta.textContent).not.toMatch(/Gemini/i);
    expect(meta.textContent).toMatch(/Tayyor izoh|Offline|Fallback|Namuna/i);
  });
});
