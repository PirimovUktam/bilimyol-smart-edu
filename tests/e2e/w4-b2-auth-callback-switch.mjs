import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { chromium } from 'playwright';

const port = Number(process.env.W4B2_E2E_PORT ?? '5201');
const host = '127.0.0.1';
const outDir = 'dist-w4b2-e2e';
const mode = 'w4b2-e2e';
const supabaseUrl = 'https://w4b2-test.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.mock';

process.env.VITE_SUPABASE_URL = supabaseUrl;
process.env.VITE_SUPABASE_ANON_KEY = supabaseKey;

const { build, preview } = await import('vite');
await build({ mode, build: { outDir } });
const server = await preview({ mode, build: { outDir }, preview: { host, port, strictPort: true } });

const baseUrl = `http://${host}:${port}`;
const userId = '00000000-0000-4000-8000-0000000004b2';
const storageKey = 'sb-w4b2-test-auth-token';

const mockUser = {
  id: userId,
  email: 'w4b2-e2e@example.test',
  role: 'authenticated',
  aud: 'authenticated',
  user_metadata: { first_name: 'Dilnoza', last_name: 'Rakhimova' },
};

const coursesFixture = [
  {
    id: 'course_math_01',
    title: 'Matematika',
    subject: 'mathematics',
    description: 'Matematika kursi',
    icon_name: 'Calculator',
    primary_color_hex: '#4F46E5',
    secondary_color_hex: '#818CF8',
    total_students_estimate: 1000,
    is_active: true,
    is_archived: false,
  },
  {
    id: 'course_eng_01',
    title: 'Ingliz tili',
    subject: 'english',
    description: 'Ingliz tili kursi',
    icon_name: 'Headphones',
    primary_color_hex: '#EC4899',
    secondary_color_hex: '#F472B6',
    total_students_estimate: 900,
    is_active: true,
    is_archived: false,
  },
  {
    id: 'course_logic',
    title: 'Mantiq',
    subject: 'logic',
    description: 'Mantiqiy fikrlash va xulosa',
    icon_name: 'Brain',
    primary_color_hex: '#0EA5E9',
    secondary_color_hex: '#38BDF8',
    total_students_estimate: 700,
    is_active: true,
    is_archived: false,
  },
];

const skillsByCourse = {
  course_math_01: [
    {
      id: 'skill_math_addition',
      course_id: 'course_math_01',
      name: 'Qo‘shish va ayirish',
      code: 'MATH_ADD',
      description: 'Asosiy arifmetika',
      order_index: 1,
      icon_name: 'Calculator',
      is_archived: false,
    },
  ],
  course_eng_01: [
    {
      id: 'skill_eng_vocab',
      course_id: 'course_eng_01',
      name: 'Vocabulary',
      code: 'ENG_VOCAB',
      description: 'Inglizcha so‘z boyligi',
      order_index: 1,
      icon_name: 'BookOpen',
      is_archived: false,
    },
  ],
  course_logic: [
    {
      id: 'skill_logic_puzzles',
      course_id: 'course_logic',
      name: 'Mantiqiy xulosa',
      code: 'LOGIC_PUZ',
      description: 'Deduksiya va qoidalar',
      order_index: 1,
      icon_name: 'Brain',
      is_archived: false,
    },
  ],
};

const roadmapByCourse = {
  course_math_01: [
    {
      id: 'node_math_addition',
      course_id: 'course_math_01',
      skill_id: 'skill_math_addition',
      title: 'Qo‘shish va ayirish',
      description: 'Matematika bosqichi',
      prerequisites: [],
      required_score: 80,
      target_lesson_id: 'lesson_math_starter',
      estimated_minutes: 8,
      order_index: 1,
      is_active: true,
      is_archived: false,
    },
  ],
  course_eng_01: [
    {
      id: 'node_eng_vocab',
      course_id: 'course_eng_01',
      skill_id: 'skill_eng_vocab',
      title: 'First English Words',
      description: 'Ingliz tili bosqichi',
      prerequisites: [],
      required_score: 70,
      target_lesson_id: 'lesson_eng_starter',
      estimated_minutes: 8,
      order_index: 1,
      is_active: true,
      is_archived: false,
    },
  ],
  course_logic: [
    {
      id: 'node_logic_starter',
      course_id: 'course_logic',
      skill_id: 'skill_logic_puzzles',
      title: 'Mantiqiy xulosa asoslari',
      description: 'Mantiq bosqichi',
      prerequisites: [],
      required_score: 70,
      target_lesson_id: 'lesson_logic_starter',
      estimated_minutes: 10,
      order_index: 1,
      is_active: true,
      is_archived: false,
    },
  ],
};

const lessonsFixture = [
  {
    id: 'lesson_math_starter',
    course_id: 'course_math_01',
    skill_id: 'skill_math_addition',
    title: 'Qo‘shish va ayirishdan boshlaymiz',
    summary: 'Asosiy tushunchalar',
    estimated_minutes: 8,
    steps: [],
    reinforcement_exercise: null,
    is_published: true,
    is_archived: false,
    is_locked: false,
  },
  {
    id: 'lesson_eng_starter',
    course_id: 'course_eng_01',
    skill_id: 'skill_eng_vocab',
    title: 'Birinchi inglizcha so‘zlar',
    summary: 'Hello va salomlashish',
    estimated_minutes: 8,
    steps: [],
    reinforcement_exercise: null,
    is_published: true,
    is_archived: false,
    is_locked: false,
  },
  {
    id: 'lesson_logic_starter',
    course_id: 'course_logic',
    skill_id: 'skill_logic_puzzles',
    title: 'Mantiq bilan tanishuv',
    summary: 'Birinchi dastur',
    estimated_minutes: 10,
    steps: [],
    reinforcement_exercise: null,
    is_published: true,
    is_archived: false,
    is_locked: false,
  },
];

async function checkNoOverflow(page, label, width) {
  const sizes = await page.evaluate(() => ({
    width: document.documentElement.clientWidth,
    scroll: document.documentElement.scrollWidth,
  }));
  assert(
    sizes.scroll <= sizes.width + 1,
    `${label} horizontal overflow at ${width}px: ${JSON.stringify(sizes)}`,
  );
}

async function checkResponsiveOverflow(page, label) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await checkNoOverflow(page, label, 1440);
  await page.setViewportSize({ width: 390, height: 844 });
  await checkNoOverflow(page, label, 390);
  await page.setViewportSize({ width: 1440, height: 900 });
}

function createDeferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function attachBackendMock(page, state) {
  return page.route(`${supabaseUrl}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const method = req.method();
    const accept = req.headers()['accept'] ?? '';
    const wantsObject = accept.includes('application/vnd.pgrst.object+json');
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        headers: {
          'x-supabase-api-version': '2024-01-01',
          'access-control-expose-headers': 'x-supabase-api-version',
        },
        body: JSON.stringify(body),
      });

    if (state.recordQueries) {
      state.recordedQueries.push(`${method} ${url.pathname}${url.search}`);
    }

    if (url.pathname === '/auth/v1/signup') {
      state.signupUrls.push(url.href);
      return json({
        id: userId,
        aud: 'authenticated',
        email: 'w4b2-e2e@example.test',
        identities: [],
        app_metadata: {},
        user_metadata: { first_name: 'Dilnoza', last_name: 'Rakhimova' },
        created_at: new Date().toISOString(),
      });
    }

    if (url.pathname === '/auth/v1/token') {
      const grantType = url.searchParams.get('grant_type');
      if (grantType === 'pkce') {
        state.pkceExchangeCount += 1;
      }
      const now = Math.floor(Date.now() / 1000);
      return json({
        access_token: 'mock-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        refresh_token: 'mock-refresh-token',
        user: mockUser,
      });
    }

    if (url.pathname === '/auth/v1/verify') {
      const now = Math.floor(Date.now() / 1000);
      return json({
        access_token: 'mock-verify-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        refresh_token: 'mock-verify-refresh-token',
        user: mockUser,
      });
    }

    if (url.pathname === '/auth/v1/user') {
      return json(mockUser);
    }

    if (url.pathname === '/rest/v1/profiles') {
      const row = {
        id: userId,
        first_name: 'Dilnoza',
        last_name: 'Rakhimova',
        display_name: 'Dilnoza Rakhimova',
        email: 'w4b2-e2e@example.test',
        avatar_url: null,
        role: 'student',
        created_at: '2026-11-30T00:00:00Z',
        updated_at: '2026-11-30T00:00:00Z',
      };
      return json(wantsObject ? row : [row]);
    }

    if (url.pathname === '/rest/v1/learner_profiles') {
      if (method === 'POST' || method === 'PATCH') {
        const body = req.postDataJSON?.() ?? {};
        if (typeof body.selected_course_id === 'string') {
          state.selectedCourseId = body.selected_course_id;
          state.persistedSelectedCourses.push(body.selected_course_id);
        }
        const row = {
          user_id: userId,
          selected_course_id: state.selectedCourseId,
          goal: 'mastery',
          daily_minutes: 15,
          initial_level: 'intermediate',
          course_levels: state.courseLevels,
          course_learning_plans: {},
          flashcard_srs_by_course: {},
          placement_score_by_course: {},
          placement_cefr_by_course: {},
          placement_skill_scores_by_course: {},
          created_at: '2026-11-30T00:00:00Z',
        };
        return json(wantsObject ? row : [row]);
      }
      if (state.learnerProfileDelayMs > 0) {
        await new Promise((res) => setTimeout(res, state.learnerProfileDelayMs));
      }
      const row = {
        user_id: userId,
        selected_course_id: state.selectedCourseId,
        goal: 'mastery',
        daily_minutes: 15,
        initial_level: 'intermediate',
        course_levels: state.courseLevels,
        course_learning_plans: {},
        flashcard_srs_by_course: {},
        placement_score_by_course: {},
        placement_cefr_by_course: {},
        placement_skill_scores_by_course: {},
        created_at: '2026-11-30T00:00:00Z',
      };
      return json(wantsObject ? row : [row]);
    }

    if (url.pathname === '/rest/v1/gamification_profiles') {
      const row = { user_id: userId, xp: 45, streak_days: 2, last_activity_date: '2026-11-30' };
      return json(wantsObject ? row : [row]);
    }

    if (url.pathname === '/rest/v1/user_preferences') {
      const row = { user_id: userId, notifications_enabled: true };
      return json(wantsObject ? row : [row]);
    }

    if (
      url.pathname === '/rest/v1/learner_skill_scores' ||
      url.pathname === '/rest/v1/lesson_progress' ||
      url.pathname === '/rest/v1/reinforcement_attempts' ||
      url.pathname === '/rest/v1/daily_learning_stats'
    ) {
      return json([]);
    }

    if (url.pathname === '/rest/v1/courses') {
      return json(coursesFixture);
    }

    if (url.pathname === '/rest/v1/learner_lessons') {
      const idFilter = url.searchParams.get('id');
      if (idFilter?.startsWith('eq.')) {
        const found = lessonsFixture.find((l) => l.id === idFilter.slice(3)) ?? null;
        return json(wantsObject ? found : found ? [found] : []);
      }
      const courseFilter = url.searchParams.get('course_id');
      if (courseFilter?.startsWith('eq.')) {
        return json(lessonsFixture.filter((l) => l.course_id === courseFilter.slice(3)));
      }
      return json(lessonsFixture);
    }

    if (url.pathname === '/rest/v1/skills') {
      const courseFilter = url.searchParams.get('course_id');
      const cid = courseFilter?.startsWith('eq.') ? courseFilter.slice(3) : 'course_math_01';
      return json(skillsByCourse[cid] ?? []);
    }

    if (url.pathname === '/rest/v1/roadmap_nodes') {
      const courseFilter = url.searchParams.get('course_id');
      const cid = courseFilter?.startsWith('eq.') ? courseFilter.slice(3) : 'course_math_01';
      if (cid === 'course_math_01' && state.delayedMathRoadmap) {
        await state.delayedMathRoadmap.promise;
      }
      return json(roadmapByCourse[cid] ?? []);
    }

    if (url.pathname === '/rest/v1/rpc/advance_placement') {
      const body = req.postDataJSON?.() ?? {};
      if (!body.p_question_id) {
        return json({
          session_id: 'sess-w4b2-e2e',
          status: 'in_progress',
          question_number: 1,
          total_questions: 3,
          question: {
            id: 'q_place_1',
            course_id: body.p_course_id || 'course_math_01',
            skill_id: 'skill_math_addition',
            text: '2 + 3 nechiga teng?',
            options: ['4', '5', '6', '7'],
            difficulty: 'easy',
          },
        });
      }
      if (body.p_question_id === 'q_place_1') {
        return json({
          session_id: 'sess-w4b2-e2e',
          status: 'in_progress',
          question_number: 2,
          total_questions: 3,
          question: {
            id: 'q_place_2',
            course_id: body.p_course_id || 'course_math_01',
            skill_id: 'skill_math_addition',
            text: '10 - 4 nechiga teng?',
            options: ['5', '6', '7', '8'],
            difficulty: 'easy',
          },
        });
      }
      if (body.p_question_id === 'q_place_2') {
        return json({
          session_id: 'sess-w4b2-e2e',
          status: 'in_progress',
          question_number: 3,
          total_questions: 3,
          question: {
            id: 'q_place_3',
            course_id: body.p_course_id || 'course_math_01',
            skill_id: 'skill_math_addition',
            text: '7 + 8 nechiga teng?',
            options: ['14', '15', '16', '17'],
            difficulty: 'medium',
          },
        });
      }
      return json({
        session_id: 'sess-w4b2-e2e',
        question_number: 3,
        total_questions: 3,
        can_retake: false,
        result: {
          attempt_id: 'attempt-w4b2-e2e',
          score: 100,
          estimated_level: 'intermediate',
          weakest_skill_id: 'skill_it_python',
          completed_at: '2026-11-30T18:00:00Z',
          skill_scores: {
            skill_it_python: {
              score: 100,
              attempt_count: 3,
              is_weakest_focus: false,
            },
          },
          answers: [
            {
              question_id: 'q_place_3',
              selected_index: 1,
              question_text: '7 + 8 nechiga teng?',
              selected_option: '15',
              correct_option: '15',
              is_correct: true,
              time_spent_seconds: 1,
              explanation: '7 + 8 = 15',
            },
          ],
        },
      });
    }

    if (url.pathname === '/rest/v1/rpc/get_math_progression') {
      return json([]);
    }

    return json([]);
  });
}

const browser = await chromium.launch();
try {
  // =========================================================================
  // SCENARIO A: Signup emailRedirectTo + /callback lifecycle (FIX-P1-39)
  // =========================================================================
  {
    const state = {
      selectedCourseId: 'course_math_01',
      courseLevels: {},
      signupUrls: [],
      pkceExchangeCount: 0,
      learnerProfileDelayMs: 0,
      recordQueries: false,
      recordedQueries: [],
      persistedSelectedCourses: [],
      delayedMathRoadmap: null,
    };
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.setDefaultTimeout(12000);

    await page.route('https://fonts.googleapis.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
    );
    await page.route('https://fonts.gstatic.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }),
    );
    await attachBackendMock(page, state);

    // 1. Signup configures /callback emailRedirectTo
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    const skipBtn = page.getByRole('button', { name: 'Ötkazib yuboriş', exact: true });
    const registerEntryBtn = page.getByRole('button', { name: 'Röyxatdan ötiş', exact: true });
    // ProductTourView is lazy-loaded on first visit. An instant isVisible() probe
    // can run before the tour renders and then wait for a Welcome CTA the tour
    // hides (CI run 48125888520). Race both entry CTAs before deciding.
    const entry = await Promise.race([
      skipBtn.waitFor({ state: 'visible', timeout: 12000 }).then(() => 'tour'),
      registerEntryBtn.waitFor({ state: 'visible', timeout: 12000 }).then(() => 'welcome'),
    ]);
    if (entry === 'tour') await skipBtn.click();
    await registerEntryBtn.click();
    await page.getByLabel('Ism', { exact: true }).fill('Dilnoza');
    await page.getByLabel('Familiya', { exact: true }).fill('Rakhimova');
    await page.getByLabel('Email manzilingiz', { exact: true }).fill('w4b2-e2e@example.test');
    await page.getByLabel('Parol', { exact: true }).fill('Secret123!');
    await page.getByLabel('Parolni takrorlang', { exact: true }).fill('Secret123!');
    await page.getByRole('button', { name: 'Röyxatdan ötiş', exact: true }).click();
    await page.getByRole('status').waitFor({ state: 'visible' });
    assert(state.signupUrls.length === 1, 'Signup request must be sent once.');
    const signupReqUrl = new URL(state.signupUrls[0]);
    assert.equal(signupReqUrl.searchParams.get('redirect_to'), `${baseUrl}/callback`);

    // 2. Expired, malformed & missing /callback params render safe UI without authenticating
    await page.goto(`${baseUrl}/callback?error=access_denied&error_code=otp_expired&error_description=Link+expired`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByText(/Tasdiqlaş havolasi muddati tugagan/).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Kiriş sahifasiga qaytiş', exact: true }).waitFor({ state: 'visible' });
    await checkResponsiveOverflow(page, 'callback-expired');

    await page.goto(`${baseUrl}/callback?token_hash=only_hash`, { waitUntil: 'domcontentloaded' });
    await page.getByText(/Tasdiqlaş havolasi notöğri yoki töliq emas/).waitFor({ state: 'visible' });
    await checkResponsiveOverflow(page, 'callback-malformed');

    await page.goto(`${baseUrl}/callback`, { waitUntil: 'domcontentloaded' });
    await page.getByText(/Tasdiqlaş parametrlari topilmadi/).waitFor({ state: 'visible' });
    await checkResponsiveOverflow(page, 'callback-missing');

    // 3. Valid PKCE /callback -> hydration -> protected course-selection/dashboard + duplicate replay + reload
    state.learnerProfileDelayMs = 150;
    await page.goto(`${baseUrl}/callback?code=pkce_signup_once`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Özingizga mos fanni tanlang|Assalomu alaykum/ }).waitFor({
      state: 'visible',
    });
    assert.equal(state.pkceExchangeCount, 1, 'PKCE code must be exchanged exactly once.');
    await checkResponsiveOverflow(page, 'callback-authenticated');

    // Duplicate replay with same ?code= must stay idempotent (no second /token?grant_type=pkce)
    state.learnerProfileDelayMs = 0;
    await page.goto(`${baseUrl}/callback?code=pkce_signup_once`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Özingizga mos fanni tanlang|Assalomu alaykum/ }).waitFor({
      state: 'visible',
    });
    assert.equal(state.pkceExchangeCount, 1, 'Duplicate callback replay must not re-exchange PKCE code.');

    // Reload on /callback with active session restores cleanly
    await page.goto(`${baseUrl}/callback`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Özingizga mos fanni tanlang|Assalomu alaykum/ }).waitFor({
      state: 'visible',
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Özingizga mos fanni tanlang|Assalomu alaykum/ }).waitFor({
      state: 'visible',
    });

    assert.deepEqual(consoleErrors, [], `Console errors in Scenario A: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Page errors in Scenario A: ${pageErrors.join('; ')}`);
    await context.close();
    console.log('PASS Scenario A: signup /callback, hydration gating, reload, duplicate replay, safe error states');
  }

  // =========================================================================
  // SCENARIO B & C: Course switch <=3 DB queries, out-of-order race, & <800ms placement final step
  // =========================================================================
  {
    const state = {
      selectedCourseId: 'course_math_01',
      courseLevels: {
        course_math_01: 'intermediate',
        course_eng_01: 'beginner',
        course_logic: 'intermediate',
      },
      signupUrls: [],
      pkceExchangeCount: 0,
      learnerProfileDelayMs: 0,
      recordQueries: false,
      recordedQueries: [],
      persistedSelectedCourses: [],
      delayedMathRoadmap: null,
    };

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await context.addInitScript(({ key, user }) => {
      const exp = Math.floor(Date.now() / 1000) + 3600;
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'mock-access-token',
          refresh_token: 'mock-refresh-token',
          expires_in: 3600,
          expires_at: exp,
          token_type: 'bearer',
          user,
        }),
      );
      localStorage.setItem('bilimyol_product_tour_done_v1', '1');
    }, { key: storageKey, user: mockUser });

    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.setDefaultTimeout(12000);

    await page.route('https://fonts.googleapis.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
    );
    await page.route('https://fonts.gstatic.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'font/woff2', body: '' }),
    );
    await attachBackendMock(page, state);

    // 1. Single course switch query budget (<= 3 REST/Auth queries)
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Assalomu alaykum/ }).waitFor({ state: 'visible' });
    await checkResponsiveOverflow(page, 'dashboard-initial');

    await page.getByRole('button', { name: 'Fanni almaştiriş', exact: true }).click();
    await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ state: 'visible' });

    state.recordedQueries = [];
    state.recordQueries = true;
    await page.getByRole('button', { name: /Ingliz tili fanini tanlaş/ }).click();
    await page.getByRole('heading', { name: /Assalomu alaykum/ }).waitFor({ state: 'visible' });
    await page.waitForTimeout(150);
    state.recordQueries = false;

    const switchQueries = state.recordedQueries.filter(
      (q) =>
        !q.startsWith('GET /auth/v1/user') &&
        !q.startsWith('GET /rest/v1/user_preferences') &&
        !q.startsWith('GET /rest/v1/daily_learning_stats'),
    );
    assert(
      switchQueries.length <= 3,
      `Expected <= 3 course-switch & roadmap DB queries per switch, got ${switchQueries.length}: ${JSON.stringify(switchQueries)}`,
    );
    assert.equal(
      switchQueries.filter((q) => q.startsWith('GET /rest/v1/learner_profiles') || q.startsWith('GET /rest/v1/profiles')).length,
      0,
      'Course switch must not trigger full profile pre-read or post-write roundtrips.',
    );

    // 2. Rapid/out-of-order delayed response course switching: latest course (course_logic) wins
    state.delayedMathRoadmap = createDeferred();
    await page.getByRole('button', { name: 'Fanni almaştiriş', exact: true }).click();
    await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ state: 'visible' });

    await page.getByRole('button', { name: /Matematika fanini tanlaş/ }).click();
    await page.getByRole('heading', { name: /Assalomu alaykum/ }).waitFor({ state: 'visible' });

    // Switch immediately to Logic while Math roadmap request is still delayed in flight
    await page.getByRole('button', { name: 'Fanni almaştiriş', exact: true }).click();
    await page.getByRole('heading', { name: 'Özingizga mos fanni tanlang' }).waitFor({ state: 'visible' });
    await page.getByRole('button', { name: /Mantiq fanini tanlaş/ }).click();
    await page.getByRole('heading', { name: /Assalomu alaykum/ }).waitFor({ state: 'visible' });

    // Release delayed stale Math roadmap response
    state.delayedMathRoadmap.resolve();
    await page.waitForTimeout(250);

    // Navigate to RoadmapView and verify latest course (course_logic) won and stale Math node never appears
    const nav = page.getByRole('navigation', { name: 'Asosiy navigatsiya' });
    await nav.getByRole('button', { name: 'Ta’lim yöli', exact: true }).click();
    await page.getByRole('heading', { name: 'Mantiqiy xulosa asoslari' }).waitFor({ state: 'visible' });
    assert.equal(await page.getByRole('heading', { name: 'Qo‘shish va ayirish' }).count(), 0);
    assert.equal(state.selectedCourseId, 'course_logic');
    await checkResponsiveOverflow(page, 'roadmap-after-race');

    // 3. Placement final-step <800ms submission succeeds cleanly (FIX-P2-10)
    await page.goto(`${baseUrl}/?view=placement`, { waitUntil: 'domcontentloaded' });
    await page.getByText('1 / 3 savol', { exact: true }).waitFor({ state: 'visible' });

    // Answer step 1 & 2 normally
    await page.getByRole('radio').nth(1).check();
    await page.getByRole('button', { name: 'Keyingi savol', exact: true }).click();
    await page.getByText('2 / 3 savol', { exact: true }).waitFor({ state: 'visible' });
    await page.waitForTimeout(850);

    await page.getByRole('radio').nth(1).check();
    await page.getByRole('button', { name: 'Keyingi savol', exact: true }).click();
    await page.getByText('3 / 3 savol', { exact: true }).waitFor({ state: 'visible' });

    // Final step (< 800ms since step 2!) must submit cleanly without fast-tap block
    await page.getByRole('radio').nth(1).check();
    await page.getByRole('button', { name: 'Natijani köriş', exact: true }).click();
    const confirmModal = page.getByRole('dialog', { name: 'Javoblarni topşirasizmi?' });
    await confirmModal.waitFor({ state: 'visible' });
    await confirmModal.getByRole('button', { name: 'Topşiriş', exact: true }).click();
    await page.getByRole('heading', { name: 'Diagnostika yakunlandi' }).waitFor({ state: 'visible' });
    await checkResponsiveOverflow(page, 'placement-completed');

    assert.deepEqual(consoleErrors, [], `Console errors in Scenario B/C: ${consoleErrors.join('; ')}`);
    assert.deepEqual(pageErrors, [], `Page errors in Scenario B/C: ${pageErrors.join('; ')}`);
    await context.close();
    console.log('PASS Scenario B & C: <=3 queries, out-of-order race safety, and final-step <800ms placement submission');
  }
} finally {
  await browser.close();
  server.httpServer.closeAllConnections?.();
  await new Promise((resolve) => server.httpServer.close(resolve));
  await rm(outDir, { recursive: true, force: true });
}
