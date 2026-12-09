// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { OnboardingView } from '@/features/onboarding/OnboardingView';
import { DictionaryLookup } from '@/features/dictionary/DictionaryLookup';
import { WelcomeView } from '@/features/auth/WelcomeView';
import { RegisterView } from '@/features/auth/RegisterView';
import { ResetPasswordView } from '@/features/auth/ResetPasswordView';
import { YolchiAIMascot } from '@/presentation/components/YolchiAIMascot';
import { ReinforcementModal } from '@/features/reinforcement/ReinforcementModal';
import { Navbar } from '@/presentation/components/Navbar';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { resolveLessonCourseId } from '@/data/repositories/SupabaseLearnerRepository';
import { readRouteFromParts } from '@/app/router/routeParsing';
import { normalizeDictionaryPhrase } from '@/app/curriculum/englishGlossary';
import { AppLogger, redactSensitiveText } from '@/core/runtime/appLogger';
import type { Course } from '@/domain/entities/Course';
import type { Question } from '@/domain/entities/Question';

const ROOT = path.resolve(__dirname, '..', '..');

const mockAuthState = {
  user: null,
  profile: {
    id: 'user-1',
    firstName: 'Ali',
    lastName: 'Valiyev',
    email: 'ali@example.test',
    role: 'student' as const,
  },
  session: { user: { id: 'user-1' } },
  isLoading: false,
  isDemoMode: true,
  isPasswordRecovery: true,
  signIn: vi.fn(),
  signUp: vi.fn(async () => ({ error: null })),
  signOut: vi.fn(async () => {}),
  setDemoUser: vi.fn(),
  resetPassword: vi.fn(),
  resendConfirmation: vi.fn(),
  updatePassword: vi.fn(async () => ({ error: null })),
};

vi.mock('@/core/context/useAuth', () => ({
  useAuth: () => mockAuthState,
}));

const sampleCourse: Course = {
  id: 'course_eng_01',
  title: 'Ingliz tili',
  titleRu: 'Английский язык',
  subject: 'english',
  description: 'CEFR A1-B1',
  descriptionRu: 'CEFR A1-B1',
  iconName: 'Languages',
  primaryColor: 'indigo-600',
  secondaryColor: 'sky-500',
  isActive: true,
  skills: ['skill_eng_vocab'],
  lessons: ['lesson_eng_starter'],
  starterLessonId: 'lesson_eng_starter',
  foundationLessonIds: ['lesson_eng_starter'],
};

const sampleQuestion: Question = {
  id: 'q_reinf_w6b4_1',
  courseId: 'course_math_01',
  skillId: 'skill_math_algebra',
  text: '2 + 2 = ?',
  options: ['3', '4', '5'],
  difficulty: 'easy',
  explanation: '2 + 2 = 4.',
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  mockAuthState.signUp.mockClear();
  mockAuthState.updatePassword.mockClear();
});

describe('FIX-P3-01: Onboarding visibility, bilingual multi-word DictionaryLookup & dead Premium CTA removal', () => {
  it('renders Goal and Daily Time controls visibly without wrapping them inside a collapsed <details>', () => {
    useCourseStore.setState({ activeCourse: sampleCourse });
    const { container } = render(
      <OnboardingView
        onComplete={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    const goalSelect = container.querySelector('#start-goal');
    const minutesSelect = container.querySelector('#start-minutes');
    expect(goalSelect).not.toBeNull();
    expect(minutesSelect).not.toBeNull();
    expect(goalSelect?.closest('details')).toBeNull();
    expect(minutesSelect?.closest('details')).toBeNull();
  });

  it('resolves multi-word English phrases from local UZ/RU flashcards offline without calling dictionaryapi.dev', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    render(<DictionaryLookup />);

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'Good morning' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText('Xayrli tong.')).toBeTruthy();
      const ruSecondary = screen.getByText('Доброе утро.');
      expect(ruSecondary).toBeTruthy();
      expect(ruSecondary.getAttribute('lang')).toBe('ru');
      expect(screen.getByText('Xayrli tong, janob Karim.')).toBeTruthy();
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('strips alternating edge whitespace/punctuation in O(n), caps raw length at 160, and does not hijack single words via phrase partials', async () => {
    expect(normalizeDictionaryPhrase('? What’s your name ?')).toBe("what's your name");
    expect(normalizeDictionaryPhrase('a'.repeat(161))).toBe('');
    expect(normalizeDictionaryPhrase(`? ${'a'.repeat(200)} ?`)).toBe('');

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            word: 'left',
            phonetic: '/lɛft/',
            meanings: [
              {
                partOfSpeech: 'adjective',
                definitions: [{ definition: 'On, towards, or relating to the west side.' }],
              },
            ],
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    render(<DictionaryLookup />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'left' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText(/relating to the west side/i)).toBeTruthy();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/entries/en/left');
  });

  it('accepts multi-word English phrase lookups when falling back to Free Dictionary API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            word: 'ice cream',
            phonetic: '/ˈaɪs kriːm/',
            meanings: [
              {
                partOfSpeech: 'noun',
                definitions: [{ definition: 'A sweet frozen food made from cream.' }],
              },
            ],
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    render(<DictionaryLookup />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '  ice   cream  ' } });
    fireEvent.submit(input.closest('form')!);

    await waitFor(() => {
      expect(screen.getByText(/sweet frozen food/i)).toBeTruthy();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('ice%20cream');
  });

  it('removes the dead "Premium Ta’lim" / "Tez orada" card from Navbar and DashboardView', () => {
    useCourseStore.setState({ activeCourse: sampleCourse });
    render(<Navbar currentView="dashboard" onNavigate={vi.fn()} />);
    expect(screen.queryByText(/Premium Ta/i)).toBeNull();

    const dashboardSrc = fs.readFileSync(
      path.join(ROOT, 'src/features/dashboard/DashboardView.tsx'),
      'utf8',
    );
    expect(dashboardSrc).not.toMatch(/dashboard\.premium\b/);
    expect(dashboardSrc).not.toContain('premiumSoonOpen');
    const navbarSrc = fs.readFileSync(
      path.join(ROOT, 'src/presentation/components/Navbar.tsx'),
      'utf8',
    );
    expect(navbarSrc).not.toMatch(/dashboard\.premium\b/);
    expect(navbarSrc).not.toContain('premiumSoonOpen');
  });
});

describe('FIX-P3-02: Valid agent sub-skill references', () => {
  it('replaces non-existent ui-ux-pro-max and verifies all repo-relative .agents paths across SKILL.md files', () => {
    const skillsDir = path.join(ROOT, '.agents/skills');
    const skillFiles = fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(skillsDir, entry.name, 'SKILL.md'))
      .filter((filePath) => fs.existsSync(filePath));

    expect(skillFiles.length).toBeGreaterThanOrEqual(3);
    for (const filePath of skillFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      expect(content, filePath).not.toContain('ui-ux-pro-max');
      const refs = content.match(/\.agents\/(?:skills|rules)\/[A-Za-z0-9._/-]+\.md/g) ?? [];
      for (const ref of refs) {
        expect(fs.existsSync(path.join(ROOT, ref)), `${filePath} -> missing ${ref}`).toBe(true);
      }
    }

    const engSkill = fs.readFileSync(
      path.join(ROOT, '.agents/skills/bilimyol-english-curriculum/SKILL.md'),
      'utf8',
    );
    expect(engSkill).toContain('.agents/skills/edtech-redesign/SKILL.md');
    expect(engSkill).toContain('.agents/rules/edtech-ui.md');

    const qaSkill = fs.readFileSync(
      path.join(ROOT, '.agents/skills/bilimyol-english-content-qa/SKILL.md'),
      'utf8',
    );
    expect(qaSkill).not.toMatch(/\bWAV\b/);
    expect(qaSkill).toMatch(/\bM4A\b/i);
  });
});

describe('FIX-P3-03: Root LICENSE, Uzbek orthography, unique Math pilot skillIds & approved addition-media storyboard', () => {
  it('ships an explicit root LICENSE referencing CC BY 4.0 third-party curriculum attributions and links it from README.md', () => {
    const licensePath = path.join(ROOT, 'LICENSE');
    expect(fs.existsSync(licensePath)).toBe(true);
    const license = fs.readFileSync(licensePath, 'utf8');
    expect(license).toMatch(/Copyright/i);
    expect(license).toContain('content/math-pilot/sources.json');
    expect(license).toMatch(/CC BY\s*\/\s*CC BY 4\.0/i);

    const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    expect(readme).toMatch(/\(LICENSE\)/);
  });

  it('keeps production curriculum and Edge source free of legacy Uzbek typos Teqlar, Chumchu, qandai, tuxtach*', () => {
    const forbidden = /\bteqlar\b|\bchumchu\b|\bqandai\b|tuxtach/i;
    const roots = [
      'src/data/datasources',
      'mobile/lib/data/datasources',
      'supabase/functions/yolchi-tutor',
      'content',
    ];
    for (const relRoot of roots) {
      const stack = [path.join(ROOT, relRoot)];
      while (stack.length > 0) {
        const current = stack.pop()!;
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
          const full = path.join(current, entry.name);
          if (entry.isDirectory()) {
            stack.push(full);
          } else if (/\.(ts|tsx|dart|json|md)$/.test(entry.name) && !entry.name.endsWith('_test.ts')) {
            const text = fs.readFileSync(full, 'utf8');
            expect(forbidden.test(text), `Forbidden typo matched in ${full}`).toBe(false);
          }
        }
      }
    }
  });

  it('assigns unique skillId values across all 7 canonical Math Mastery Pilot objectives (splitting skill_math_expressions)', () => {
    const mathCurriculum = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'content/math/curriculum.json'), 'utf8'),
    ) as { pilotLessons: Array<{ nodeId: string; skillId: string }> };

    expect(mathCurriculum.pilotLessons).toHaveLength(7);
    const exprNode = mathCurriculum.pilotLessons.find((n) => n.nodeId === 'node_math_expressions');
    const algNode = mathCurriculum.pilotLessons.find((n) => n.nodeId === 'node_math_alg');
    expect(exprNode?.skillId).toBe('skill_math_expressions');
    expect(algNode?.skillId).toBe('skill_math_algebra');
    const uniqueSkills = new Set(mathCurriculum.pilotLessons.map((n) => n.skillId));
    expect(uniqueSkills.size).toBe(7);
  });

  it('marks content/math-pilot/addition-media.json approved (not draft) with valid sequential 40s scenes', () => {
    const media = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'content/math-pilot/addition-media.json'), 'utf8'),
    ) as {
      reviewStatus: string;
      durationSeconds: number;
      scenes: Array<{ start: number; end: number; narration: string; visual: string }>;
    };
    expect(media.reviewStatus).toBe('approved');
    let cursor = 0;
    for (const scene of media.scenes) {
      expect(scene.start).toBe(cursor);
      expect(scene.end).toBeGreaterThan(scene.start);
      cursor = scene.end;
    }
    expect(cursor).toBe(media.durationSeconds);
  });
});

describe('FIX-P3-04: Welcome scope badge, uniform 8-char password policy, path aliases & collision-safe mascot SVG IDs', () => {
  it('replaces unlabeled 6 870 545 · +9,3% stat on WelcomeView with real 4-subject curriculum scope', () => {
    render(<WelcomeView onRegister={vi.fn()} onLogin={vi.fn()} />);
    expect(screen.queryByText(/6\s*870\s*545/)).toBeNull();
    expect(screen.getByText(/4 ta fan/i)).toBeTruthy();
  });

  it('enforces the 8-character password minimum on both RegisterView and ResetPasswordView matching supabase/config.toml', async () => {
    const configToml = fs.readFileSync(path.join(ROOT, 'supabase/config.toml'), 'utf8');
    expect(configToml).toMatch(/minimum_password_length\s*=\s*8/);

    const reg = render(<RegisterView onNavigateLogin={vi.fn()} />);
    const regPassword = reg.container.querySelector<HTMLInputElement>('#register-password')!;
    const regConfirm = reg.container.querySelector<HTMLInputElement>('#register-confirm')!;
    expect(regPassword.minLength).toBe(8);
    expect(regConfirm.minLength).toBe(8);
    const inputs = reg.getAllByRole('textbox');
    fireEvent.change(inputs[0]!, { target: { value: 'Ali' } });
    fireEvent.change(inputs[2]!, { target: { value: 'ali@example.test' } });
    fireEvent.change(regPassword, { target: { value: 'abc1234' } });
    fireEvent.change(regConfirm, { target: { value: 'abc1234' } });
    fireEvent.submit(regPassword.closest('form')!);
    expect(await reg.findByRole('alert')).toBeTruthy();
    expect(mockAuthState.signUp).not.toHaveBeenCalled();
    reg.unmount();

    const reset = render(<ResetPasswordView onNavigateLogin={vi.fn()} />);
    const resetPassword = reset.container.querySelector<HTMLInputElement>('#reset-password')!;
    const resetConfirm = reset.container.querySelector<HTMLInputElement>('#reset-confirm')!;
    expect(resetPassword.minLength).toBe(8);
    expect(resetConfirm.minLength).toBe(8);
    fireEvent.change(resetPassword, { target: { value: 'abc1234' } });
    fireEvent.change(resetConfirm, { target: { value: 'abc1234' } });
    fireEvent.submit(resetPassword.closest('form')!);
    expect(await reset.findByRole('alert')).toBeTruthy();
    expect(mockAuthState.updatePassword).not.toHaveBeenCalled();
  });

  it('maps /courses, /courses/, /roadmap/, and /dashboard/ path aliases to canonical AppView values', () => {
    expect(readRouteFromParts('/courses', '', '').view).toBe('course-selection');
    expect(readRouteFromParts('/courses/', '', '').view).toBe('course-selection');
    expect(readRouteFromParts('/', '?view=courses', '').view).toBe('course-selection');
    expect(readRouteFromParts('/roadmap/', '', '').view).toBe('roadmap');
    expect(readRouteFromParts('/dashboard/', '', '').view).toBe('dashboard');
    expect(readRouteFromParts('/constructor', '', '').view).toBe('welcome');
    expect(readRouteFromParts('/__proto__', '', '').view).toBe('welcome');
    expect(readRouteFromParts('/invalid', '?view=courses', '').view).toBe('welcome');
    expect(readRouteFromParts('/unknown/path', '', '#roadmap').view).toBe('welcome');
    expect(readRouteFromParts('', '', '#roadmap').view).toBe('roadmap');
  });

  it('generates globally unique SVG <defs> IDs across multiple mounted <YolchiAIMascot /> instances with zero unused accent gradient defs', () => {
    const { container } = render(
      <div>
        <YolchiAIMascot mood="happy" />
        <YolchiAIMascot mood="explaining" />
      </div>,
    );
    const defsIds = Array.from(container.querySelectorAll('defs [id]')).map((el) => el.id);
    expect(defsIds.length).toBe(8);
    expect(new Set(defsIds).size).toBe(8);
    expect(defsIds.some((id) => id.includes('robotAccentGrad'))).toBe(false);
  });
});

describe('FIX-P3-05: AbortError alert visibility, structured logging, portable test fonts & untracked desktop registrants', () => {
  it('surfaces a visible role="alert" notice when completeReinforcement rejects with AbortError', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const abortErr = new Error('Cancelled');
    abortErr.name = 'AbortError';
    const completeMock = vi.fn().mockRejectedValueOnce(abortErr);
    useRoadmapStore.setState({
      roadmap: null,
      isUpdating: false,
      error: null,
      completeReinforcement: completeMock,
    });
    useLearnerStore.setState({ profile: null });

    render(
      <ReinforcementModal
        isOpen
        courseId="course_math_01"
        skillId="skill_math_algebra"
        lessonId="lesson_math_algebra_01"
        question={sampleQuestion}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByText('4'));
    fireEvent.click(screen.getByRole('button', { name: /tekshir/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeTruthy();
    });
    expect(warnSpy).toHaveBeenCalled();
  });

  it('prioritizes AbortError over stale roadmap store error, clears alert on option edit, and never leaks raw non-abort error text', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const abortErr = new Error('Cancelled');
    abortErr.name = 'AbortError';
    const completeMock = vi
      .fn()
      .mockRejectedValueOnce(abortErr)
      .mockRejectedValueOnce(new Error('RAW_SECRET_DETAIL'));
    useRoadmapStore.setState({
      roadmap: null,
      isUpdating: false,
      error: 'Old network error',
      completeReinforcement: completeMock,
    });
    useLearnerStore.setState({ profile: null });

    render(
      <ReinforcementModal
        isOpen
        courseId="course_math_01"
        skillId="skill_math_algebra"
        lessonId="lesson_math_algebra_01"
        question={sampleQuestion}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByText('4'));
    fireEvent.click(screen.getByRole('button', { name: /tekshir/i }));

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert.textContent).not.toContain('Old network error');
    });

    // Editing selection clears alert state immediately.
    fireEvent.click(screen.getByText('3'));
    expect(screen.queryByRole('alert')).toBeNull();

    // Non-abort unexpected throw shows static localized fallback without raw error text.
    fireEvent.click(screen.getByText('4'));
    fireEvent.click(screen.getByRole('button', { name: /tekshir/i }));
    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert.textContent).not.toContain('RAW_SECRET_DETAIL');
      expect(alert.textContent).not.toContain(':.');
      expect(alert.textContent?.trim().length).toBeGreaterThan(0);
    });
  });

  it('redacts bearer tokens, JWTs, API/service keys, URL userinfo, and sensitive pairs in AppLogger before truncation', () => {
    const sample = [
      'Authorization: Bearer super_secret_token_123',
      'jwt=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.sig_part',
      'key=sb_secret_abcdef123456',
      'gkey=AIzaSyAbCdEfGhIjKlMnOpQr',
      'https://alice:hunter2@db.example.test/postgres?refresh_token=rt_999&code=pkce_777',
      '{"password":"mySecretPassword","cookie":"sid=xyz"}',
    ].join(' ');
    const redacted = redactSensitiveText(sample);
    for (const secret of [
      'super_secret_token_123',
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      'sb_secret_abcdef123456',
      'AIzaSyAbCdEfGhIjKlMnOpQr',
      'alice:hunter2',
      'rt_999',
      'pkce_777',
      'mySecretPassword',
      'sid=xyz',
    ]) {
      expect(redacted).not.toContain(secret);
    }

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    AppLogger.warn('AuthTest', 'Failed call', new Error(`Bearer topSecret999 ${'x'.repeat(300)}`));
    const logged = JSON.stringify(warnSpy.mock.calls[0]);
    expect(logged).not.toContain('topSecret999');
    expect(logged).toContain('[REDACTED]');

    // Escaped quotes inside JSON strings, multi-cookie headers, and benign DB codes vs OAuth ?code=
    const edgeSample = [
      '{"password":"ab\\"cd_escaped_secret","code":"pkce_json_secret_88"}',
      'Set-Cookie: a=1; sid=second_cookie_secret; HttpOnly',
      'url=https://app.example.test/callback?code=pkce_oauth_secret_99&state=ok',
      'PostgrestError: duplicate key value violates unique constraint code=23505',
    ].join('\n');
    const edgeRedacted = redactSensitiveText(edgeSample);
    expect(edgeRedacted).not.toContain('cd_escaped_secret');
    expect(edgeRedacted).not.toContain('pkce_json_secret_88');
    expect(edgeRedacted).not.toContain('second_cookie_secret');
    expect(edgeRedacted).not.toContain('pkce_oauth_secret_99');
    expect(edgeRedacted).toContain('23505');
  });

  it('instruments targeted unexpected auth, dashboard, and admin catch blocks with AppLogger.warn', () => {
    const authSrc = fs.readFileSync(path.join(ROOT, 'src/core/context/AuthContext.tsx'), 'utf8');
    expect(authSrc).toContain("AppLogger.warn('AuthContext', 'Unexpected password reset request error'");
    expect(authSrc).toContain("AppLogger.warn('AuthContext', 'Unexpected confirmation resend error'");
    expect(authSrc).toContain("AppLogger.warn('AuthContext', 'Unexpected password update error'");

    const dashSrc = fs.readFileSync(path.join(ROOT, 'src/features/dashboard/DashboardView.tsx'), 'utf8');
    expect(dashSrc).toContain("AppLogger.warn('DashboardView'");

    const adminSrc = fs.readFileSync(path.join(ROOT, 'src/features/admin/AdminDashboardView.tsx'), 'utf8');
    expect(adminSrc).toContain("AppLogger.warn('AdminDashboardView'");
  });

  it('logs repository errors via AppLogger.warn in resolveLessonCourseId while returning null safely', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await resolveLessonCourseId('lesson_missing', null, {
      getLessonById: async () => {
        throw new Error('network timeout');
      },
    });
    expect(result).toBeNull();
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('forbids hardcoded workstation paths (C:\\Users\\ or C:\\Windows\\) anywhere under mobile/test/', () => {
    const testRoot = path.join(ROOT, 'mobile/test');
    const stack = [testRoot];
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.name.endsWith('.dart')) {
          const text = fs.readFileSync(full, 'utf8');
          expect(text, full).not.toMatch(/C:[\\/]+(?:Users|Windows)[\\/]/i);
        }
      }
    }
  });

  it('keeps generated desktop Flutter plugin registrant files untracked and gitignored', () => {
    const tracked = execFileSync(
      'git',
      [
        'ls-files',
        'mobile/linux/flutter/generated_plugin_registrant.*',
        'mobile/linux/flutter/generated_plugins.cmake',
        'mobile/macos/Flutter/GeneratedPluginRegistrant.swift',
        'mobile/windows/flutter/generated_plugin_registrant.*',
        'mobile/windows/flutter/generated_plugins.cmake',
      ],
      { cwd: ROOT, encoding: 'utf8' },
    ).trim();
    expect(tracked).toBe('');

    const mobileGitignore = fs.readFileSync(path.join(ROOT, 'mobile/.gitignore'), 'utf8');
    expect(mobileGitignore).toContain('/windows/flutter/generated_plugin_registrant.cc');
    expect(mobileGitignore).toContain('/linux/flutter/generated_plugin_registrant.cc');
    expect(mobileGitignore).toContain('/macos/Flutter/GeneratedPluginRegistrant.swift');
  });

  it('removes stale 69/69 test count from mobile/README.md and lists all SQL regression suites in supabase/tests/README.md', () => {
    const mobileReadme = fs.readFileSync(path.join(ROOT, 'mobile/README.md'), 'utf8');
    expect(mobileReadme).not.toContain('69/69');
    expect(mobileReadme).not.toContain('**to‘g‘ri javob**');
    expect(mobileReadme).not.toContain('qora panel');

    const sqlReadme = fs.readFileSync(path.join(ROOT, 'supabase/tests/README.md'), 'utf8');
    const sqlFiles = fs
      .readdirSync(path.join(ROOT, 'supabase/tests'))
      .filter((name) => name.endsWith('.sql'))
      .sort();
    expect(sqlFiles).toContain('beginner_learning_start_regression.sql');
    for (const file of sqlFiles) {
      expect(sqlReadme, `supabase/tests/README.md missing ${file}`).toContain(file);
    }
  });
});
