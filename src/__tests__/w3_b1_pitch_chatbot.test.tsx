// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { GeminiAIServiceError, GeminiAITutorService } from '@/data/services/GeminiAITutorService';
import type { AskTutorRequest, AskTutorResponse, IAITutorService } from '@/data/services/IAITutorService';
import { PitchShowcaseView } from '@/features/pitch/PitchShowcaseView';
import { DemoShowcaseView } from '@/features/pitch/DemoShowcaseView';

const ROOT = process.cwd();

if (typeof globalThis.IntersectionObserver === 'undefined') {
  globalThis.IntersectionObserver = class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() { return []; }
    root = null;
    rootMargin = '';
    thresholds = [];
  } as unknown as typeof IntersectionObserver;
}

describe('W3-B1 (FIX-P1-02) /pitch Real Yo‘lchi AI Chatbot & Copy Honesty', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setDemoRuntimeActive(false);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    setDemoRuntimeActive(false);
    vi.restoreAllMocks();
  });

  it('removes fake setTimeout chatbot, stale Gemini 2.5 Flash claims, and keeps zero secrets in /pitch and /demo', () => {
    const pitchSrc = fs.readFileSync(path.join(ROOT, 'src/features/pitch/PitchShowcaseView.tsx'), 'utf8');
    const demoSrc = fs.readFileSync(path.join(ROOT, 'src/features/pitch/DemoShowcaseView.tsx'), 'utf8');

    expect(pitchSrc).not.toMatch(/setTimeout\s*\(/);
    expect(pitchSrc).not.toMatch(/Gemini\s*2\.5\s*Flash/i);
    expect(pitchSrc).not.toMatch(/gemini-2\.5-flash/i);
    expect(demoSrc).not.toMatch(/Gemini\s*2\.5\s*Flash/i);
    expect(demoSrc).not.toMatch(/gemini-2\.5-flash/i);

    for (const src of [pitchSrc, demoSrc]) {
      expect(src).not.toMatch(/AIza[0-9A-Za-z_-]{10,}/);
      expect(src).not.toMatch(/VITE_GEMINI|VITE_AI_|service_role|sb_secret_/i);
    }
  });

  it('sends custom questions to askTutor with AbortSignal/timeoutMs, shows loading & prevents duplicate sends, and displays honest OpenCode metadata', async () => {
    let resolveReply!: (value: AskTutorResponse) => void;
    const askTutor = vi.fn<(req: AskTutorRequest) => Promise<AskTutorResponse>>().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveReply = resolve;
        }),
    );
    const service: IAITutorService = {
      explainMistake: vi.fn(),
      askTutor,
    };

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
        aiTutorService={service}
      />,
    );

    const input = screen.getByLabelText(/Yo‘lchi AI ga savol/i);
    const sendBtn = screen.getByRole('button', { name: /Savolni yuborish/i });

    fireEvent.change(input, { target: { value: 'Kvadrat tenglama diskriminanti nima?' } });
    fireEvent.click(sendBtn);

    // Loading state visible and duplicate send blocked while request is in flight
    expect(screen.getByText(/tahlil qilmoqda/i)).toBeTruthy();
    expect((sendBtn as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(sendBtn);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(askTutor).toHaveBeenCalledTimes(1);

    const callArg = askTutor.mock.calls[0][0];
    expect(callArg.message).toBe('Kvadrat tenglama diskriminanti nima?');
    expect(callArg.signal).toBeInstanceOf(AbortSignal);
    expect(callArg.timeoutMs).toBe(15000);

    resolveReply({
      tutorName: 'Yo‘lchi AI',
      answer: 'Diskriminant D = b^2 - 4ac formula bilan hisoblanadi.',
      isAiGenerated: true,
      isDeterministicFallback: false,
      isFallback: false,
      provider: 'opencode',
      model: 'glm-5.3-flash-free',
      status: 200,
      latencyMs: 245,
      errorCategory: 'none',
    });

    await waitFor(() => {
      expect(screen.getByText(/Diskriminant D = b\^2 - 4ac/)).toBeTruthy();
    });

    const badge = screen.getByTestId('pitch-provider-status');
    expect(badge.textContent).toContain('OpenCode');
    expect(badge.textContent).toContain('glm-5.3-flash-free');
    expect(badge.textContent).toContain('245 ms');
    expect(badge.textContent).not.toMatch(/Gemini/i);
  });

  it('routes sample prompt clicks to real backend askTutor and renders honest Gemini provider badge', async () => {
    const askTutor = vi.fn<(req: AskTutorRequest) => Promise<AskTutorResponse>>().mockResolvedValueOnce({
      tutorName: 'Yo‘lchi AI',
      answer: 'Server javobi: Present Perfect hozirgi natija bilan bog‘liq.',
      isAiGenerated: true,
      isDeterministicFallback: false,
      isFallback: false,
      provider: 'gemini',
      model: 'gemini-3.6-flash',
      status: 200,
      latencyMs: 180,
      errorCategory: 'none',
    });

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
        aiTutorService={{ explainMistake: vi.fn(), askTutor }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Present Perfect va Past Simple/i }));

    await waitFor(() => {
      expect(screen.getByText(/Server javobi: Present Perfect/)).toBeTruthy();
    });
    expect(askTutor).toHaveBeenCalledTimes(1);
    const badge = screen.getByTestId('pitch-provider-status');
    expect(badge.textContent).toContain('Gemini');
    expect(badge.textContent).toContain('gemini-3.6-flash');
    expect(badge.textContent).toContain('180 ms');
  });

  it('surfaces 503 unavailable error with role="alert" and recovers on Retry without duplicating user message', async () => {
    const askTutor = vi
      .fn<(req: AskTutorRequest) => Promise<AskTutorResponse>>()
      .mockRejectedValueOnce(new GeminiAIServiceError('tutor.unavailable'))
      .mockResolvedValueOnce({
        tutorName: 'Yo‘lchi AI',
        answer: 'Tiklangan javob: umumiy maxraj EKUK orqali topiladi.',
        isAiGenerated: true,
        isDeterministicFallback: false,
        isFallback: false,
        provider: 'gemini',
        model: 'gemini-3.6-flash',
        status: 200,
        latencyMs: 195,
        errorCategory: 'none',
      });

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
        aiTutorService={{ explainMistake: vi.fn(), askTutor }}
      />,
    );

    const input = screen.getByLabelText(/Yo‘lchi AI ga savol/i);
    fireEvent.change(input, { target: { value: 'EKUK qanday topiladi?' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    const alertEl = await screen.findByRole('alert');
    expect(alertEl.textContent).toMatch(/vaqtincha ishlamayapti/i);

    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/i }));

    await waitFor(() => {
      expect(screen.getByText(/Tiklangan javob: umumiy maxraj EKUK/)).toBeTruthy();
    });
    expect(askTutor).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getAllByText('EKUK qanday topiladi?')).toHaveLength(1);
  });

  it('shows explicit auth-required alert and navigation when unauthenticated visitor receives 401 tutor.unauthorized', async () => {
    const onNavigateAiTutor = vi.fn();
    const askTutor = vi
      .fn<(req: AskTutorRequest) => Promise<AskTutorResponse>>()
      .mockRejectedValueOnce(new GeminiAIServiceError('tutor.unauthorized'));

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={onNavigateAiTutor}
        aiTutorService={{ explainMistake: vi.fn(), askTutor }}
      />,
    );

    const input = screen.getByLabelText(/Yo‘lchi AI ga savol/i);
    fireEvent.change(input, { target: { value: 'Logarifm qoidasi?' } });
    fireEvent.click(screen.getByRole('button', { name: /Savolni yuborish/i }));

    const alertEl = await screen.findByRole('alert');
    expect(alertEl.textContent).toMatch(/Sessiya tugagan|qayta kiring/i);
    const signInBtn = screen.getByRole('button', { name: /Kirish|Hisobga kirish/i });
    fireEvent.click(signInBtn);
    expect(onNavigateAiTutor).toHaveBeenCalledTimes(1);
  });

  it('handles AbortController timeout / abort errors cleanly with Retry', async () => {
    const askTutor = vi
      .fn<(req: AskTutorRequest) => Promise<AskTutorResponse>>()
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            const abortErr = new Error('The operation was aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          }),
      )
      .mockResolvedValueOnce({
        tutorName: 'Yo‘lchi AI',
        answer: 'Qayta urinish muvaffaqiyatli yakunlandi.',
        isAiGenerated: true,
        isDeterministicFallback: false,
        isFallback: false,
        provider: 'gemini',
        model: 'gemini-3.6-flash',
        status: 200,
        latencyMs: 140,
        errorCategory: 'none',
      });

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
        aiTutorService={{ explainMistake: vi.fn(), askTutor }}
      />,
    );

    const input = screen.getByLabelText(/Yo‘lchi AI ga savol/i);
    fireEvent.change(input, { target: { value: 'Sekin javob testi' } });
    fireEvent.click(screen.getByRole('button', { name: /Savolni yuborish/i }));

    const alertEl = await screen.findByRole('alert');
    expect(alertEl.textContent).toContain('Yo‘lchi AI javob vaqti tugadi');

    fireEvent.click(screen.getByRole('button', { name: /Qayta urinish/i }));
    await waitFor(() => {
      expect(screen.getByText(/Qayta urinish muvaffaqiyatli yakunlandi/)).toBeTruthy();
    });
    expect(askTutor).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText('Sekin javob testi')).toHaveLength(1);
  });

  it('detects isTimeout when GeminiAITutorService rejects with tutor.unavailable while signal is aborted (non-user abort)', async () => {
    const OriginalAbortController = globalThis.AbortController;
    let capturedController: AbortController | null = null;
    vi.spyOn(globalThis, 'AbortController').mockImplementation(function () {
      capturedController = new OriginalAbortController();
      return capturedController;
    } as unknown as () => AbortController);

    const askTutor = vi
      .fn<(req: AskTutorRequest) => Promise<AskTutorResponse>>()
      .mockImplementationOnce(async () => {
        capturedController?.abort();
        throw new GeminiAIServiceError('tutor.unavailable');
      });

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
        aiTutorService={{ explainMistake: vi.fn(), askTutor }}
      />,
    );

    const input = screen.getByLabelText(/Yo‘lchi AI ga savol/i);
    fireEvent.change(input, { target: { value: 'Timeout bilan uzilgan savol' } });
    fireEvent.click(screen.getByRole('button', { name: /Savolni yuborish/i }));

    const alertEl = await screen.findByRole('alert');
    expect(alertEl.textContent).toContain('Yo‘lchi AI javob vaqti tugadi');
    expect(screen.getByRole('button', { name: /Qayta urinish/i })).toBeTruthy();
  });

  it('clears loading immediately on mid-flight Cancel when askTutor ignores AbortSignal, blocks late resolution, and preserves second request loading state', async () => {
    let resolveFirst!: (value: AskTutorResponse) => void;
    let resolveSecond!: (value: AskTutorResponse) => void;
    let firstSignal: AbortSignal | undefined;

    const askTutor = vi
      .fn<(req: AskTutorRequest) => Promise<AskTutorResponse>>()
      .mockImplementationOnce(
        ({ signal }) =>
          new Promise((resolve) => {
            firstSignal = signal;
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
        aiTutorService={{ explainMistake: vi.fn(), askTutor }}
      />,
    );

    const input = screen.getByLabelText(/Yo‘lchi AI ga savol/i);
    const sendBtn = screen.getByRole('button', { name: /Savolni yuborish/i });

    fireEvent.change(input, { target: { value: 'Birinchi savol' } });
    fireEvent.click(sendBtn);

    expect(screen.getByText(/tahlil qilmoqda/i)).toBeTruthy();

    // User clicks Cancel while first promise ignores AbortSignal
    const cancelBtn = await screen.findByRole('button', { name: /Bekor qilish/i });
    fireEvent.click(cancelBtn);

    expect(firstSignal?.aborted).toBe(true);
    expect(screen.queryByText(/tahlil qilmoqda/i)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();

    // Start second request immediately after Cancel
    fireEvent.change(input, { target: { value: 'Ikkinchi savol' } });
    fireEvent.click(sendBtn);
    expect(screen.getByText(/tahlil qilmoqda/i)).toBeTruthy();

    // First cancelled promise resolves late — must NOT leak answer, overwrite badge, or clear second loading state
    resolveFirst({
      tutorName: 'Yo‘lchi AI',
      answer: 'LATE_LEAKED_RESPONSE',
      isAiGenerated: true,
      isDeterministicFallback: false,
      isFallback: false,
      provider: 'opencode',
      model: 'glm-5.3-flash-free',
      status: 200,
      latencyMs: 999,
      errorCategory: 'none',
    });

    await waitFor(() => {
      expect(screen.queryByText(/LATE_LEAKED_RESPONSE/)).toBeNull();
    });
    expect(screen.getByTestId('pitch-provider-status').textContent).not.toContain('OpenCode');
    expect(screen.getByText(/tahlil qilmoqda/i)).toBeTruthy();

    // Second request resolves normally
    resolveSecond({
      tutorName: 'Yo‘lchi AI',
      answer: 'IKKINCHI_JAVOB_OK',
      isAiGenerated: true,
      isDeterministicFallback: false,
      isFallback: false,
      provider: 'gemini',
      model: 'gemini-3.6-flash',
      status: 200,
      latencyMs: 120,
      errorCategory: 'none',
    });

    await waitFor(() => {
      expect(screen.getByText(/IKKINCHI_JAVOB_OK/)).toBeTruthy();
    });
    expect(screen.queryByText(/tahlil qilmoqda/i)).toBeNull();
    expect(screen.getByTestId('pitch-provider-status').textContent).toContain('Gemini · gemini-3.6-flash · 120 ms');
  });

  it('does not inject an error alert when user clicks Cancel and askTutor rejects on AbortSignal', async () => {
    const askTutor = vi.fn<(req: AskTutorRequest) => Promise<AskTutorResponse>>().mockImplementation(
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new GeminiAIServiceError('tutor.unavailable'));
          });
        }),
    );

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
        aiTutorService={{ explainMistake: vi.fn(), askTutor }}
      />,
    );

    const input = screen.getByLabelText(/Yo‘lchi AI ga savol/i);
    fireEvent.change(input, { target: { value: 'Bekor qilinadigan savol' } });
    fireEvent.click(screen.getByRole('button', { name: /Savolni yuborish/i }));

    const cancelBtn = await screen.findByRole('button', { name: /Bekor qilish/i });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.queryByText(/tahlil qilmoqda/i)).toBeNull();
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('transparently labels Demo / Oflayn rejim when using GeminiAITutorService without Supabase/live provider', async () => {
    setDemoRuntimeActive(true);
    const realService = new GeminiAITutorService();

    render(
      <PitchShowcaseView
        onNavigateDemo={() => {}}
        onNavigateApp={() => {}}
        onNavigateAiTutor={() => {}}
        aiTutorService={realService}
      />,
    );

    const initialBadge = screen.getByTestId('pitch-provider-status');
    expect(initialBadge.textContent).toMatch(/Demo|Oflayn/i);
    expect(initialBadge.textContent).not.toMatch(/Gemini 2\.5/i);

    const input = screen.getByLabelText(/Yo‘lchi AI ga savol/i);
    fireEvent.change(input, { target: { value: 'Funksiya nima?' } });
    fireEvent.click(screen.getByRole('button', { name: /Savolni yuborish/i }));

    await waitFor(() => {
      const badge = screen.getByTestId('pitch-provider-status');
      expect(badge.textContent).toMatch(/Demo|Oflayn|zaxira/i);
      expect(badge.textContent).not.toMatch(/Gemini/i);
    });
  });

  it('DemoShowcaseView contains no stale Gemini 2.5 Flash claims', () => {
    const { container } = render(
      <DemoShowcaseView
        onNavigateCourses={() => {}}
        onNavigateDashboard={() => {}}
        onNavigateAiTutor={() => {}}
        onNavigatePitch={() => {}}
      />,
    );
    expect(container.textContent ?? '').not.toMatch(/Gemini\s*2\.5\s*Flash/i);
  });
});
