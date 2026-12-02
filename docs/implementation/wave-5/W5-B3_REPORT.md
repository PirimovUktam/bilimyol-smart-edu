# BilimYo‘l Smart Edu — Wave 5 · Batch `W5-B3` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-5-b3-performance-audio-optimization` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_5_b3_performance_audio_optimization`
- **Starting Commit (`W5-B2` HEAD):** `dc6929beb0f4ed5f543a7ef025c79062d74b2500`
- **Implementation Commits:** `390e656` (`390e656bf7d798d8ba5d779764f295e43f583857`; `389` files changed, `+5,947 / -1,861`) + review hardening `9b63829` (`9b63829e0e1699e74f6f0d48b067e64ca4f4a8aa`; `19` files changed, `+1,271 / -500`) + Round 2 lifecycle/seek/heap/e2e hardening `02e9587` (`02e9587d6be21bfb32a2b1c50e3c2f1d7e1f0ea1`; `16` files changed, `+934 / -134`; separate documentation & tracker commit follows immediately)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Database Migrations & Lockfiles:** `42` migrations (`+1` forward idempotent audio-path migration `supabase/migrations/20261209000100_w5_b3_english_audio_m4a_paths.sql` + SQL regression suite `supabase/tests/w5_b3_english_audio_m4a_paths_regression.sql`); `package-lock.json` and `mobile/pubspec.lock` untouched (`0` new npm or pub packages)
- **Batch Scope (`6 / 6 FIXED_LOCAL`):** `FIX-P1-04`, `FIX-P1-52`, `FIX-P1-53`, `FIX-P2-27`, `FIX-P2-28`, `FIX-P2-29`
- **Non-Overlap Boundary (`FIX-P1-03` vs `FIX-P1-04`):** `W4-B3` (`4d7405c`) already remediated `FIX-P1-03` (daily study goal card binding & Mobile `recordSessionHeartbeat`); zero `FIX-P1-03` logic was re-implemented or double-counted in `W5-B3`.
- **Wave 5 Status:** **`17 / 22 FIXED_LOCAL`** (`W5-B1` `4/4` + `W5-B2` `7/7` + `W5-B3` `6/6` complete; stops cleanly before `W5-B4`)

---

## 1. Remediated Findings (`6 / 6 FIXED_LOCAL`, Commits `390e656` + `9b63829` + `02e9587`)

1. **`FIX-P1-04` (`PROD-06`, `P1`) — Auth Conversion Friction, Mobile 1-Click Demo Parity & `71`-File English `.wav → .m4a` Compression (`FIXED_LOCAL`)**
   - **Web `/register` 1-Click Demo Escape Hatch (`src/features/auth/RegisterView.tsx:13, 83-96`):**
     - Added the localized `"Namuna hisobi bilan kirish"` / `"Войти в демо-режим"` (`setDemoUser`) outline button + storage notice on `RegisterView.tsx` matching `LoginView.tsx:69-72`, eliminating the signup dead-end when email confirmation is delayed or Supabase is unreachable.
   - **Mobile `LoginScreen` 1-Click Demo Mode with Remote Config (`mobile/lib/features/auth/login_screen.dart:112-160, 382`):**
     - Removed the `!SupabaseConfig.hasRemoteConfiguration` suppression on `LoginScreen` (`line 382`) so 1-click Demo mode (`authRepo.isDemoModeAllowed`) is visible in non-production builds even when `--dart-define=SUPABASE_URL=...` is configured, while remaining strictly fail-closed (`false`) when `APP_ENV=production`.
     - Hardened `_submitLogin` and `_handleQuickDemo` (`lines 80-90, 120-129`) to invalidate `learningRemindersProvider` alongside `authSessionUserIdProvider`, `learnerStateNotifierProvider`, `dailyActivityProvider`, `knowledgeMapProvider`, `courseStateNotifierProvider`, `roadmapStateNotifierProvider`, `placementStateNotifierProvider`, and `lessonSessionNotifierProvider` for complete cross-session isolation.
   - **71-File English Audio Compression (`public/lesson-media/english/**/*.m4a`, `mobile/assets/lesson_media/english/**/*.m4a`, `content/english/*.json`, `mobile/lib/data/datasources/english/*.dart`, `src/data/datasources/english/flashcardCatalog.ts`, `supabase/migrations/20261209000100_w5_b3_english_audio_m4a_paths.sql`, `supabase/tests/w5_b3_english_audio_m4a_paths_regression.sql`):**
     - Transcoded all `71` uncompressed PCM `.wav` English audio clips (`22,050 Hz` mono) to `64 kbps` AAC-LC `.m4a` (`ISO Media MP4A / ftyp M4A`), cutting per-platform audio payload from **`17,012,422 B` (`16.22 MiB`) to `3,561,920 B` (`3.40 MiB`, `-79.1%`; `-25.65 MiB` combined across Web + Mobile)** and removing all `71` `.wav` files on both platforms.
     - Updated canonical JSON schemas/manifests, Mobile Dart datasources, Web flashcard catalog, media validators (`scripts/prepare-english-media.mjs`, `scripts/validate-english-curriculum.mjs`, `scripts/verify-english-media.py`, `scripts/validate-all-curricula.mjs`), both `mobile/test/e2e/` (`157/157`) and `mobile/e2e_suite/` (`tier1_features_test.dart` `T1-F2-03` & `tier4_scenarios_test.dart` `T4-02`), and verified idempotent forward SQL migration `20261209000100_w5_b3_english_audio_m4a_paths.sql` + `w5_b3_english_audio_m4a_paths_regression.sql` against PostgreSQL `17.11` (`23/23` SQL suites passed).
   - **TDD `RED → GREEN` Evidence:** `src/__tests__/w5_b3_performance_audio_and_media.test.tsx` (`12/12` passed), `mobile/test/features/w5_b3_performance_audio_and_memory_test.dart` (`13/13` passed), `mobile/e2e_suite/english_e2e_suite_test.dart` (`T1-F2-03` & `T4-02` `2/2` passed).

2. **`FIX-P1-52` (`PERF10-03`, `P1`) — Web Startup Bundle Splitting, Safe Lazy Supabase Init, Curriculum Shard Isolation, Non-Blocking `ru` Boot & Zero-CLS `<NavbarSkeleton />` (`FIXED_LOCAL`)**
   - **Entry Chunk & HTTP/1.1 Waterfall Consolidation (`src/main.tsx`, `src/app/router/AppRouter.tsx`, `src/core/config/supabase.ts`, `src/core/context/AuthContext.tsx`, `src/core/preferences/productTour.ts`, `src/presentation/components/{LearningText,withMotionPreferences}.tsx`, `src/features/tour/ProductTourView.tsx`, `vite.config.ts`):**
     - Removed `framer-motion` from `ProductTourView.tsx` and lazy-loaded `ProductTourView`, `LoginView`, `RegisterView`, `ForgotPasswordView`, `ResetPasswordView`, `AuthCallbackView`, and `Navbar` (`loadNavbarModule()` + synchronous `preloadedNavbar` fast path) in `AppRouter.tsx` (with zero-flicker `preloadProductTourIfInitialEntry()` only on cold `/` or `/tour`).
     - Converted `katex` (`76.65 KiB` gz), `@supabase/supabase-js` (`53.35 KiB` gz), `framer-motion` (`41.62 KiB` gz), and `canvas-confetti` (`4.20 KiB` gz) to true on-demand dynamic imports; updated `AuthContext.tsx` (`hasPersistedOrCallbackSupabaseAuth`, including `readStorageWithFallback(RECOVERY_USER_STORAGE_KEY)`) so cold anonymous/demo visitors do not download `vendor-supabase` until auth interaction or persisted `sb-*-auth-token` / recovery / callback params exist.
     - Added `getSupabaseClient()` (`src/core/config/supabase.ts:266-268`) and wired lazy client resolution across all 5 live services/repositories (`GeminiAITutorService.ts`, `SupabaseCourseRepository.ts`, `SupabaseLearnerRepository.ts`, `SupabaseLessonRepository.ts`, `AdminContentService.ts`) so cold guest live requests (e.g., `/pitch` Yo‘lchi AI chat before login) lazily initialize `@supabase/supabase-js` instead of dereferencing a null `supabase` binding.
     - Consolidated shared shell modules into `app-shell` + `vendor-icons` in `vite.config.ts`, collapsing initial preloaded tags from `15` (`235.23 KiB` gz JS) to **`6` (`5` JS + `1` CSS = `141.92 KiB` gz JS, `-39.7%`, single HTTP/1.1 RTT wave)**.
   - **Demo Curriculum Shard Isolation (`src/data/datasources/{courses,lessons,stemLessons,roadmaps}.ts`, `src/data/datasources/english/roadmapNodes.ts`, `src/data/repositories/{InMemoryCourseRepository,InMemoryLessonRepository}.ts`):**
     - Removed static English curriculum imports (`./english/a1`, `./english`) from `courses.ts`, converted `PLACEMENT_QUESTIONS` (`86.20 kB` raw / `25.37 kB` gz) in `InMemoryCourseRepository.ts` to an on-demand dynamic `import('../datasources/questions')` inside `getPlacementQuestions()`, and decoupled `ensureEngLevelLoaded` in `InMemoryLessonRepository.ts` from `stemLessons.ts` (`146.81 kB` raw / `37.04 kB` gz), cutting workspace route JS transfer by **an additional `-189 KB` to `-213 KB` (`-37%` to `-52%`)** (`dashboard_demo` `549.1 KB → 189.3 KB`, `roadmap_eng_31nodes` `649.3 KB → 267.5 KB`, `lesson_math_graph` `647.4 KB → 355.5 KB`, `lesson_eng_audio_fc` `647.4 KB → 298.4 KB`).
   - **Non-Blocking Russian (`ru`) Boot, Parallel Workspace Hydration & `<NavbarSkeleton />` (`src/main.tsx:16-24`, `src/app/router/AppRouter.tsx`, `src/app/store/useCourseStore.ts`):**
     - Replaced blocking `await setLanguage('ru')` before `createRoot` in `src/main.tsx` with immediate `createRoot().render()` + reactive `useTranslation` re-render once `messages.ru.ts` loads.
     - Parallelized `loadProfile()` and `loadCourses(profilePromise)` in `AppRouter.tsx` / `useCourseStore.ts`.
     - Added `<NavbarSkeleton />` (`workspace-sidebar`, `workspace-mobile-header`, `workspace-mobile-nav`) in `AppRouter.tsx`, cutting Desktop workspace CLS from **`0.5913` to `0.0507` (`-91.4%`)** and Mobile Slow-4G workspace CLS from **`0.1293` to `0.0702`** (`8/8` routes `< 0.1`).
   - **TDD `RED → GREEN` Evidence:** `src/__tests__/w5_b3_performance_audio_and_media.test.tsx` (`12/12`), `src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` (`6/6`), `tests/e2e/w5-b3-perf-benchmark.mjs`.

3. **`FIX-P1-53` (`PERF10-04`, `P1`) — Flutter Audio Focus Coordinator, Lazy On-Play Asset Decoding, Async Cancellation Guards & Leaf `positionListenable` Updates (`FIXED_LOCAL`)**
   - **Singleton Exclusive Playback Focus (`mobile/lib/core/audio/lesson_audio_controller.dart:131-160`):**
     - Implemented `LessonAudioFocusCoordinator.instance.claimFocus(this)` / `releaseFocus(this)` across `JustAudioLessonController` and `FakeLessonAudioController` so starting playback on `FlashcardDeckWidget` automatically pauses `LessonMediaWidget` (and vice versa), eliminating simultaneous dual-audio collisions.
   - **Zero-Allocation `initState` Metadata Prep & Async `setAsset` Race Guards (`lesson_audio_controller.dart:184-190, 232-238, 314-356, 461-590`, `lesson_media_widget.dart:87-105, 231-241`, `flashcard_deck_widget.dart`):**
     - Deferred `AudioPlayer()` construction and native `player.setAsset(...)` decoding until explicit `play()` / `replay()` via `prepareAsset(...)` (`prepareAssetLazy`), keeping native codec allocations at `0` when opening a lesson or flipping flashcards without tapping audio, while preserving pre-play and mid-decode `seek(pos)` slider positions (`_pendingSeekPosition`) so first lazy `play()` seeks the native `AudioPlayer` before starting playback and `replay()` resets to `Duration.zero`.
     - Guarded in-flight async `setAsset` decoding with `_playGeneration` and `_pendingPlay` (`isActivelyPlayingOrBuffering`) + pre-decode `claimFocus(this)` so app backgrounding (`AppLifecycleState.paused`/`inactive`/`hidden`/`detached`), route push/cover (`didPushNext`), manual `pause()`/`stop()`/`dispose()`, or tapping Play on a second audio card while the first is still decoding immediately cancels the pending `player.play()` (`0` background audio leaks, `0` focus-steal races).
   - **Leaf `ValueListenableBuilder<Duration>` Isolation (`lesson_audio_controller.dart:194-218`, `lesson_media_widget.dart:140-164, 520-585`, `flashcard_deck_widget.dart:152-176`):**
     - Exposed `positionListenable` (`ValueNotifier<Duration>`) and filtered card-level `stateStream` `setState()` to structural status/duration/speed/error transitions only, reducing full-card rebuilds during `5Hz` `positionStream` playback ticks from **`5/sec` to `0/sec`**.
   - **TDD `RED → GREEN` Evidence:** `mobile/test/features/w5_b3_performance_audio_and_memory_test.dart` (`13/13` passed: `20` & `15` `positionStream` ticks = `0` `AppCard` rebuilds; `0` `setAsset` calls on mount; pre-play & mid-decode `seek(pos)` preserved on lazy `play()`; mutual pause on overlapping `play()`; `0` `play()` calls after mid-decode backgrounding or focus displacement).

4. **`FIX-P2-27` (`PERF10-05`, `P2`) — Web React Re-Render Isolation, Memoized KaTeX & CMS Cards, `rAF` Scroll Coalescing & GPU Composited Animations (`FIXED_LOCAL`)**
   - **Memoized `AuthProvider` Context & Atomic/`useShallow` Selectors (`src/core/context/AuthContext.tsx:1258-1295`, `DashboardView.tsx`, `RoadmapView.tsx`, `InteractiveLessonView.tsx`, `ReinforcementModal.tsx`, `YolchiAIChatView.tsx`):**
     - Wrapped `AuthProvider` value and auth callbacks (`signIn`, `signUp`, `signOut`, `setDemoUser`, etc.) in `useMemo`/`useCallback`, migrated multi-field Zustand store selectors across core workspace views to atomic/`useShallow` selectors, and conditionally mounted `<ReinforcementModal>` only when `showReinforcementModal` is true.
   - **Memoized Node, Message & Admin CMS Cards + `512`-Entry KaTeX Cache (`RoadmapView.tsx`, `YolchiMessageBubble.tsx`, `AdminDashboardView.tsx:79-415`, `src/presentation/components/LearningText.tsx:9-23`):**
     - Extracted `React.memo` components across `RoadmapView` (`RoadmapNodeCard`), `YolchiMessageBubble`, and all `4` `AdminDashboardView` CMS tabs (`AdminCourseCard`, `AdminSkillRow`, `AdminLessonCard`, `AdminQuestionCard`) with `useCallback` handlers and row-reference reconciliation (preventing full-list unmount/remount churn on archive/publish toggles), and added a bounded `512`-entry `katexHtmlCache` + `memo` `<Formula>` so parent re-renders invoke `katex.renderToString` `0` extra times for identical LaTeX.
   - **`requestAnimationFrame` Scroll Coalescing & GPU-Composited Shimmer/Timeline (`YolchiAIChatView.tsx`, `AILessonGeneratingCard.tsx`, `DemoShowcaseView.tsx`):**
     - Coalesced streaming chat auto-scroll (`scrollHeight` layout read) behind a single `requestAnimationFrame` per frame in `YolchiAIChatView.tsx`, migrated `AILessonGeneratingCard.tsx` shimmer from layout-triggering `left` to GPU-composited `animate={{ x: ['-100%', '200%'] }}`, and decoupled `setActiveChapterIndex` out of the `60fps` `setCurrentSeconds` state updater in `DemoShowcaseView.tsx`.
   - **TDD `RED → GREEN` Evidence:** `src/__tests__/w5_b3_performance_audio_and_media.test.tsx` (`12/12`), `src/__tests__/w4_b2_admin_and_views.test.tsx` (`7/7`).

5. **`FIX-P2-28` (`PERF10-06`, `P2`) — Flutter `.select(...)` Keystroke Isolation, Sliver Virtualization, Zero-`saveLayer` `EdTechReveal`, `RepaintBoundary`, `CappedAssetImage` & Const Catalog Map (`FIXED_LOCAL`)**
   - **Granular `ref.watch`/`listenManual` `.select(...)` & Keystroke Isolation (`interactive_lesson_screen.dart:106-111`, `roadmap_screen.dart`, `core_providers.dart`):**
     - Narrowed `InteractiveLessonScreen` (`ref.watch` & `ref.listenManual`) and `RoadmapScreen` subscriptions with `.select(...)` and isolated free-text input state so typing `5+` characters triggers **`0` root `Scaffold` rebuilds and `0` heartbeat sync callbacks**; enabled `.autoDispose` on route-scoped `knowledgeMapProvider`.
   - **Virtualized `CustomScrollView` + `SliverList.builder`, Static `AppCard`, Const `englishCatalogCardLessonIdMap` & Live Seed Heap Isolation (`roadmap_screen.dart`, `app_card.dart`, `curriculum_catalog.dart`, `welcome_screen.dart`, `ai_tutor_screen.dart`, `lessons_data.dart`, `in_memory_lesson_repository.dart`):**
     - Migrated `RoadmapScreen` from eager `SingleChildScrollView(Column)` to keyed `CustomScrollView` + `SliverList.builder` (with `_LiveScrollSyncSliver` preserving pre-`pump()` `Scrollable.ensureVisible` hit-testing), virtualizing offscreen `A2`–`C2` items on Frame 1; updated `AppCard` to render a plain `Container` (`0` `AnimatedContainer` state/tickers) when `onTap == null`; converted `englishCatalogCardLessonIdMap` (`49` entries) in `curriculum_catalog.dart` to a compile-time `const Map<String, String>`; decoupled `WelcomeScreen` cold boot (`tourMiniLessonTitleUz` / `tourMiniQuestion`), Live-mode `AITutorScreen` (`authRepo.isDemoModeActive`), and single-lesson Demo lookups (`SeedLessonCatalog.byId`) from eagerly materializing all `58` offline `seedLessons` on the Dart heap (`0` lessons materialized on cold boot and in Live mode).
   - **Invariant-Tree Zero-`saveLayer` `EdTechReveal`, `4/4` `RepaintBoundary`s & DPR-Aware `CappedAssetImage` (`edtech_reveal.dart`, `yolchi_ai_mascot.dart`, `math_function_graph_widget.dart`, `audio_sim_wave_widget.dart`, `roadmap_screen.dart`, `capped_asset_image.dart`, `welcome_screen.dart`, `lesson_media_widget.dart`, `flashcard_deck_widget.dart`):**
     - Rewrote `EdTechReveal` using an invariant `RepaintBoundary -> FadeTransition -> AnimatedBuilder -> Transform.translate` ancestor tree driven by `Interval`/`Curves.easeOutCubic` (`kAlwaysCompleteAnimation` when disabled), keeping stateful descendant `Element`/`State` subtrees mounted continuously across `waiting -> animating -> completed` (`initState == 1`, `deactivate == 0`, `dispose == 0`, `0` `Opacity` `saveLayer` widgets in any phase, `0` active `Ticker`s after completion).
     - Wrapped all `4` `CustomPaint` / animated waveform widgets (`YolchiAIMascot`, `MathFunctionGraphWidget`, `AudioSimWaveWidget`, `_KnowledgePathPainter`) in `RepaintBoundary`.
     - Implemented `CappedAssetImage extends AssetImage` (`mobile/lib/core/widgets/capped_asset_image.dart`) using `dart:ui` `TargetImageSize(width: maxDecodeWidth)` (`clamp(240, 1080)`) across `WelcomeScreen`, `LessonMediaWidget`, and `FlashcardDeckWidget` so assets downscale on lower-DPR viewports without upscaling smaller intrinsic PNGs while preserving `is AssetImage` compatibility.
   - **TDD `RED → GREEN` Evidence:** `mobile/test/features/w5_b3_performance_audio_and_memory_test.dart` (`13/13`), `mobile/test/features/w5_b3_seed_heap_isolation_test.dart` (`1/1`), `mobile/test/features/w5_b1_formula_deeplink_and_ui_test.dart` (`7/7`).

6. **`FIX-P2-29` (`PERF10-07`, `P2`) — Immutable `/assets/*` Caching, Metadata-Only `/demo` Video, Explicit Image Dimensions, Single `HTMLAudioElement` Reuse, Avatar Compression & Dead Image Pruning (`FIXED_LOCAL`)**
   - **Immutable Hashed Asset Headers (`vercel.json`):**
     - Added `Cache-Control: public, max-age=31536000, immutable` for `/assets/(.*)` and excluded `/assets/`, `/images/`, `/fonts/`, `/lesson-media/`, and `/videos/` from the `max-age=0, must-revalidate` HTML rule and SPA `/index.html` rewrite.
   - **`/demo` `<video preload="metadata">`, Explicit `<img>` Dimensions & Single `Audio` Reuse (`DemoShowcaseView.tsx`, `PitchShowcaseView.tsx`, `LessonMediaPlayer.tsx`, `FlashcardDeck.tsx`):**
     - Changed `/demo` `<video>` from eager `preload="auto"` to `preload="metadata"` (saving **`4.37 MiB`** of eager full-video transfer; Desktop `/demo` media transfer holds at `270 KB` metadata/range, Mobile `/demo` media transfer = **`0 B`**).
     - Added explicit intrinsic `width`/`height`, `loading="lazy"`, and `decoding="async"` across all `5/5` JSX `<img>` tags (`PitchShowcaseView` 3 team cards, `LessonMediaPlayer`, `FlashcardDeck`), and refactored `FlashcardDeck.tsx` to reuse a single `HTMLAudioElement` instance (`audioRef`) with `pause()` + `removeAttribute('src')` unmount cleanup instead of `new Audio(src)` per tap.
   - **Avatar Downscaling (`-97.5%`) & `25`-File Dead `public/images/` Pruning (`public/images/`):**
     - Resized `public/images/team/{abdurauf_normuminov,dildora_hamdamova,oktam_pirimov}.jpg` to `160×160` progressive JPEG (`666,082 B` [`650.47 KiB`] → **`16,638 B` [`16.25 KiB`, `-97.5%`]**) and deleted all `25` unreferenced files in `public/images/` (including `9/11` byte-identical `demo_screens/*.png`), reducing `public/images/` from **`6,566,807 B` (`6.26 MiB`) to `16,638 B` (`16.25 KiB`, `-99.7%`)**.
   - **TDD `RED → GREEN` Evidence:** `src/__tests__/w5_b3_performance_audio_and_media.test.tsx` (`12/12`), `src/__tests__/LighthouseAndAgenticCompliance.test.ts` (`5/5`).

---

## 2. Before (`dc6929b`) vs After (`390e656` + `9b63829`) Performance & Memory Benchmarks

### 2.1 Web Production Bundle & Asset Footprint

| Metric | Before (`W5-B2` `dc6929b`) | After (`W5-B3` `9b63829`) | Delta |
|---|---:|---:|---:|
| Initial Preloaded Tag Count (`index.html`) | `15` (`14` JS + `1` CSS) | **`6` (`5` JS + `1` CSS)** | **`-9` tags (`1` HTTP/1.1 RTT wave)** |
| Initial Preloaded JS (Raw / Gzip / Brotli) | `808,271 B` / `240,872 B` (`235.23 KiB`) / `209,452 B` | **`467,722 B` / `145,327 B` (`141.92 KiB`) / `124,692 B` (`121.77 KiB`)** | **`-39.7%` gzip (`-95.55 KB`)** |
| Initial Preloaded Total JS+CSS (Gzip / Brotli) | `265,491 B` (`259.27 KiB`) / `228,575 B` | **`170,004 B` (`166.02 KiB`) / `143,852 B` (`140.48 KiB`)** | **`-36.0%` gzip (`-95.49 KB`)** |
| `vendor-katex` (`76.65 KiB` gz) in Entry / Non-Math | Eagerly bundled in entry | **`0 B` (lazy on formula render only)** | **`-100%` on non-formula routes** |
| `vendor-supabase` (`53.35 KiB` gz) on Cold Guest Boot | Eagerly preloaded & invoked | **`0 B` (lazy `getSupabaseClient` on auth/API use)** | **`-100%` on cold guest/demo boot** |
| Workspace JS Transfer (`dashboard_demo` / `roadmap_eng_31nodes`) | `549.1 KB` / `649.3 KB` | **`189.3 KB` / `267.5 KB`** | **`-65.5%` / `-58.8%` JS transfer** |
| Workspace JS Transfer (`lesson_math_graph` / `lesson_eng_audio_fc`) | `647.4 KB` / `647.4 KB` | **`355.5 KB` / `298.4 KB`** | **`-45.1%` / `-53.9%` JS transfer** |
| `public/lesson-media/english` (`71` audio files) | `71` `.wav` = `17,012,422 B` (`16.22 MiB`) | **`71` `.m4a` = `3,561,920 B` (`3.40 MiB`)** | **`-79.1%` (`-13.45 MB`)** |
| `public/images/` Total (`team/` + dead screenshots) | `28` files = `6,566,807 B` (`6.26 MiB`) | **`3` files = `16,638 B` (`16.25 KiB`)** | **`-99.7%` (`-6.55 MB`)** |

### 2.2 Reproducible Chromium CDP Benchmark (`tests/e2e/w5-b3-perf-benchmark.mjs`, Playwright `1.59` + CDP)

Measured identically across all 8 canonical routes + Russian cold boot under **Desktop (`1440×900`, unthrottled)** and **Stage 10 Mobile Slow-4G + 4× CPU (`375×812 @3x`, `1.6 Mbps` = `200 KB/s` download, `750 Kbps` upload, `150 ms` RTT, `4×` CPU slowdown)** over local HTTP/1.1 (`gzip`):

| Route & Profile | FCP Before (`dc6929b`) → After (`02e9587`) | LCP Before (`dc6929b`) → After (`02e9587`) | CLS Before → After | TBT Before → After | JS Transfer Before → After |
|---|---|---|---|---|---|
| **`tour_cold` (`/`) — Desktop** | `304ms → 208ms` | `464ms → 208ms` (`-55%`) | `0.0002 → 0.0000` | `43ms → 0ms` | `247.0 KB → 148.8 KB` (`-39.8%`) |
| **`tour_cold` (`/`) — Mobile Slow-4G** | `2352ms → 2232ms` | **`2744ms → 2232ms` (`< 2.5s`)** | `0.0005 → 0.0001` | `267ms → 0ms` (`-100%`) | `247.0 KB → 148.8 KB` (`-39.8%`) |
| **`welcome_landing` (`/`) — Desktop** | `232ms → 196ms` | `356ms → 228ms` (`-36%`) | `0.0496 → 0.0000` | `0ms → 0ms` | `247.0 KB → 144.2 KB` (`-41.6%`) |
| **`welcome_landing` (`/`) — Mobile Slow-4G** | `2216ms → 2036ms` | **`2900ms → 2452ms` (`< 2.5s`)** | **`0.0704 → 0.0000`** | `177ms → 0ms` (`-100%`) | `247.0 KB → 144.2 KB` (`-41.6%`) |
| **`pitch_showcase` (`/pitch`) — Desktop** | `252ms → 168ms` | `380ms → 208ms` (`-45%`) | `0.0000 → 0.0000` | `113ms → 41ms` | `277.9 KB → 160.5 KB` (`-42.2%`, media `666.9 KB → 17.4 KB`) |
| **`pitch_showcase` (`/pitch`) — Mobile Slow-4G** | `2284ms → 2216ms` | `2736ms → 2524ms` (`-212ms`) | `0.0002 → 0.0000` | `386ms → 0ms` (`-100%`) | `277.9 KB → 160.5 KB` (`-42.2%`) |
| **`demo_showcase` (`/demo`) — Desktop** | `256ms → 148ms` | `312ms → 208ms` (`-33%`) | `0.0000 → 0.0000` | `0ms → 0ms` | `261.3 KB → 194.1 KB` (`-25.7%`, media `270.2 KB`) |
| **`demo_showcase` (`/demo`) — Mobile Slow-4G** | `2464ms → 1980ms` | **`3216ms → 2340ms` (`< 2.5s`)** | `0.0127 → 0.0000` | `0ms → 0ms` | `261.3 KB → 194.1 KB` (`-25.7%`, media `0 B`) |
| **`dashboard_demo` (`/?view=dashboard`) — Desktop** | `236ms → 124ms` | `1564ms → 1216ms` (`-22%`) | **`0.5913 → 0.0507`** | `0ms → 0ms` | **`549.1 KB → 189.3 KB` (`-65.5%`)** |
| **`dashboard_demo` (`/?view=dashboard`) — Mobile Slow-4G** | `2416ms → 1904ms` | **`6424ms → 3748ms` (`-2676ms`)** | **`0.1293 → 0.0702`** | `2ms → 50ms` | **`549.1 KB → 189.3 KB` (`-65.5%`)** |
| **`roadmap_eng_31nodes` (`/?view=roadmap`) — Desktop** | `248ms → 124ms` | `1060ms → 692ms` (`-35%`) | **`0.5913 → 0.0546`** | `0ms → 21ms` | **`664.3 KB → 278.2 KB` (`-58.1%`)** |
| **`roadmap_eng_31nodes` (`/?view=roadmap`) — Mobile Slow-4G** | `2140ms → 1864ms` | **`6740ms → 3700ms` (`-3040ms`)** | **`0.1293 → 0.0767`** | `202ms → 53ms` (`-74%`) | **`649.3 KB → 268.6 KB` (`-58.6%`)** |
| **`lesson_math_graph` (`lesson_math_functions_03`) — Desktop** | `288ms → 160ms` | `956ms → 700ms` (`-27%`) | `0.0171 → 0.0195` | `14ms → 0ms` | **`647.4 KB → 355.5 KB` (`-45.1%`)** |
| **`lesson_math_graph` (`lesson_math_functions_03`) — Mobile Slow-4G** | `2324ms → 2104ms` | **`6580ms → 4584ms` (`-1996ms`)** | `0.0453 → 0.0507` | `334ms → 285ms` (`-15%`) | **`647.4 KB → 355.5 KB` (`-45.1%`)** |
| **`lesson_eng_audio_fc` (`lesson_eng_a1_m1_greetings`) — Desktop** | `264ms → 184ms` | `872ms → 740ms` (`-15%`) | `0.0216 → 0.0240` | `0ms → 0ms` | **`647.4 KB → 298.4 KB` (`-53.9%`)** |
| **`lesson_eng_audio_fc` (`lesson_eng_a1_m1_greetings`) — Mobile Slow-4G** | `2244ms → 2064ms` | **`6264ms → 4384ms` (`-1880ms`)** | `0.0655 → 0.0686` | `120ms → 101ms` (`-16%`) | **`647.4 KB → 298.4 KB` (`-53.9%`, `0 B` `katex`/`stem`)** |
| **`welcome_landing_ru` (`/` w/ `ru`) — Mobile Slow-4G** | `2124ms → 2084ms` | **`2656ms → 2480ms` (`< 2.5s`)** | **`0.0707 → 0.0000`** | `51ms → 32ms` (`-37%`) | `247.0 KB → 160.9 KB` (`-34.9%`, non-blocking `ru`) |

- **Transparent Slow-4G `< 2.5s` Target Disclosure:**
  - Under Stage 10 Mobile Slow-4G (`1.6 Mbps` = `200 KB/s`, `150 ms` RTT, `4×` CPU) over local unencrypted HTTP/1.1 (`gzip`, max `6` connections, without CDN HTTP/2+Brotli): **`8/8` routes + `ru` boot achieve `FCP < 2.5s` (`1,864–2,232ms`)**, **`8/8` routes pass Core Web Vitals `CLS < 0.1` (`0.0000–0.0767`)**, **`tour_cold` (`2,232ms`), `welcome_landing` (`2,452ms`), `demo_showcase` (`2,340ms`), and `welcome_landing_ru` (`2,480ms`) achieve `LCP < 2.5s`**, and `/pitch` sits at `2,524ms` (`+24ms` over `2.5s` under local HTTP/1.1 connection serialization; `2,440ms` on prior run).
  - The 4 offline Demo workspace deep-links (`roadmap_eng_31nodes` `3,700ms`, `dashboard_demo` `3,748ms`, `lesson_eng_audio_fc` `4,384ms`, `lesson_math_graph` `4,584ms`) improved by **`1,880–3,040 ms`** and **`-45.1%` to `-65.5%` JS transfer** vs `W5-B2` (`dc6929b`), with shell `FCP` painting in `1,864–2,104ms < 2.5s`, while final data-card `LCP` remains bounded above `2.5s` by sequential client-side `AppRouter` → lazy route view → `InMemory*Repository` + curriculum shard round-trips over HTTP/1.1 without SSR or HTTP/2+Brotli.

### 2.3 Flutter Asset Size, Audio Allocation & Decoded RGBA8888 Memory Audit

| Metric | Before (`W5-B2` `dc6929b`) | After (`W5-B3` `9b63829`) | Delta |
|---|---:|---:|---:|
| Bundled English Audio (`mobile/assets/lesson_media/english`) | `71` `.wav` = `17,012,422 B` (`16.22 MiB`; `19.38 MiB` in Stage 10 audit) | **`71` `.m4a` = `3,561,920 B` (`3.40 MiB`)** | **`-79.1%` (`-13.45 MB`)** |
| Native `AudioPlayer`s Allocated on Lesson / Flashcard Mount | `1–2` eager `AudioPlayer`s + immediate WAV decode | **`0` until user taps Play (`prepareAssetLazy`)** | **`-100%` idle native players** |
| Simultaneous Active `AudioPlayer`s & In-Flight `setAsset` Races | `2` (lesson + flashcard overlap; unguarded async `setAsset`) | **`<= 1` (`LessonAudioFocusCoordinator` + `_playGeneration` / `_pendingPlay`)** | **`0` dual-audio or background play leaks** |
| Full-Card `setState()` Rebuilds on `5Hz` `positionStream` | `5 rebuilds/sec` per active card | **`0 rebuilds/sec` (`ValueListenableBuilder<Duration>`)** | **`-100%` card rebuild churn** |
| Live-Mode & Cold-Boot Offline Seed Heap Inflation | `58` `seedLessons` (`a1/a2/b1LessonsData` + STEM) eagerly materialized on `WelcomeScreen` cold boot, Live `AITutorScreen`, & `_englishCardLessonIdMap` | **`0` offline `seedLessons` materialized on `WelcomeScreen` cold boot & Live-mode `AITutorScreen` (`1` on single-key Demo lookup via `SeedLessonCatalog.byId`; `const` `englishCatalogCardLessonIdMap`)** | **`-100%` cold-boot & Live-mode `seedLessons` heap allocations** |
| `RoadmapScreen` (`course_eng_01`) Initial Frame Build | `56` items + `60–120` `AnimatedContainer`/`EdTechReveal` tickers | **Keyed `CustomScrollView` + `SliverList.builder` (`37` `A2`–`C2` items unbuilt on Frame 1; `0` static `AppCard` `AnimatedContainer`s)** | **`~66%` offscreen items virtualized** |
| `18` Bundled PNGs Decoded RGBA8888 (`360dp @ 1.5x` = `540px` cap via `CappedAssetImage`) | `33,546,240 B` (`31.99 MiB`) if all decoded at full `800×600` / `768×515` | **`15,721,920 B` (`14.99 MiB`) across all `18` (`~0.83–0.88 MiB` per active screen image)** | **`-53.1%` at `540px` (`0` upscaling above intrinsic `768`/`800px`)** |

---

## 3. Independent 3-Track Review + Skeptical Second-Pass Audit Verdicts

All three required review tracks PLUS an independent skeptical second-pass audit (`9b63829`) were executed and verified `GREEN`:
1. **Track 1 — Code Reviewer (`APPROVE`):** Verified Clean Architecture layer boundaries (`0` domain→data/presentation or feature→data leaks; `AdminDashboardView.tsx` memoized components preserve `W4-B1` import isolation; `AdminContentService.saveLesson` preserves `W0-B3` `requireAdminSession()` first-call ordering; `GeminiAITutorService.ts` preserves `W3` Edge Function contract), `W0-B2` answer-key bundle isolation (`6/6`), and idempotent PostgreSQL `17.11` migration + `23/23` SQL regression suites.
2. **Track 2 — Performance Reviewer (`APPROVE`):** Eliminated the `780+ kB` raw (`208+ KiB` gz) English/Placement/STEM dead-chunk leak in `courses.ts`, `InMemoryCourseRepository.ts`, and `InMemoryLessonRepository.ts` (`-37%` to `-52%` workspace JS transfer beyond `390e656`), wrapped all `4` `AdminDashboardView` CMS list item types in `React.memo` (resolving the full-suite `w4_b2_admin_and_views.test.tsx` timeout), converted `englishCatalogCardLessonIdMap` to a compile-time `const`, and narrowed `InteractiveLessonScreen` `listenManual` with `.select(...)`.
3. **Track 3 — Adversarial Challenger (`APPROVE`):** Caught and fixed the production cold-guest `supabase === null` crash across all `5` live services/repositories (`getSupabaseClient()` + `readStorageWithFallback(RECOVERY_USER_STORAGE_KEY)`), added `loadNavbarModule()` workspace preloading in `AppRouter.tsx` (eliminating `<NavbarSkeleton />` suspense stalls under `w5_b1`), and closed `JustAudioLessonController` async `setAsset` backgrounding (`AppLifecycleState.paused`) and overlapping focus-steal races (`_playGeneration` + `_pendingPlay`).

---

## 4. Final Post-Review Verification Matrix

| Layer | Exact Command / Gate | Exit Code | Verified Result & Counts |
|---|---|---|---|
| **Web Typecheck & Lint** | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` | `0` / `0` / `0` | `0` TS errors (`tsc -b` & `tsconfig.test.json`); `0` lint errors (`9` pre-existing `react(only-export-components)` warnings across `282` files) |
| **Web Full Vitest** | `npm test` | `0` | **`82/82` test files, `557/557` tests passed (`0` failed)**, incl. **`12/12`** `w5_b3_performance_audio_and_media.test.tsx`, **`7/7`** `w4_b2_admin_and_views.test.tsx`, **`11/11`** `w5_b1_accessibility_ux_and_design.test.tsx`, & **`6/6`** `W0B2BundleAnswerKeyIsolation.test.ts` |
| **Web Production Build** | `npm run build` | `0` | `2411` modules transformed (`0` errors); `6` initial preloaded assets (`141.92 KiB` gz JS / `121.77 KiB` br JS) |
| **Web Playwright E2E** | `npm run test:e2e` | `0` | **All Playwright E2E suites passed** (`run.mjs` incl. `product-tour.mjs`, `journey.mjs`, `pitch-chatbot.mjs`, `w5-b1`, `w5-b2`, `pilot-knowledge-map.mjs` + `w4-b2-auth-callback-switch.mjs` Scenarios A/B/C) |
| **Web Slow-4G Benchmark** | `node tests/e2e/w5-b3-perf-benchmark.mjs` | `0` | Uncontended Desktop + Stage 10 Mobile Slow-4G (`1.6 Mbps`, `150ms` RTT, `4×` CPU) CDP benchmark across all `8` routes + `ru` boot |
| **Flutter Static Analysis** | `flutter analyze --no-pub --fatal-infos` | `0` | **`No issues found!`** |
| **Flutter Full Suite** | `flutter test --no-pub -j 4` + `e2e_suite` `.m4a` suites | `0` | **`693` passed, `2` pre-existing env-gated skips (`local_supabase_test.dart`), `0` failed**, incl. **`13/13`** `w5_b3_performance_audio_and_memory_test.dart`, **`1/1`** `w5_b3_seed_heap_isolation_test.dart`, **`7/7`** `w5_b1_formula_deeplink_and_ui_test.dart`, **`157/157`** `mobile/test/e2e/`, & **`2/2`** `mobile/e2e_suite/` `.m4a` placement audio suites (`T1-F2-03`, `T4-02`) |
| **PostgreSQL `17.11` SQL** | Disposable PG `17.11` (`42` migrations + `2x` idempotency + `supabase/tests/*.sql`) | `0` | **`42/42` migrations + `2x` idempotency + `23/23` SQL regression suites passed** (incl. `w5_b3_english_audio_m4a_paths_regression.sql`; `0` leftover `postgres` processes) |
| **Deno Edge Function** | `deno check --no-lock supabase/functions/yolchi-tutor/index.ts`, `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` | `0` / `0` | Clean typecheck; **`46 passed \| 0 failed`** |
| **Curriculum & Media Validators** | `validate-english-curriculum.mjs`, `verify-english-media.py`, `validate-all-curricula.mjs` | `0` / `0` / `0` | All `71` `.m4a` audio assets (`ftyp` + RMS/peak/duration), `15` lesson PNGs, `33` English + `25` STEM lessons verified (`0` regressions) |
| **Hygiene & Boundaries** | `git diff --check`, lockfile & worktree check | `0` | `0` whitespace errors, `0` secrets/`.env` diffs, `package-lock.json` & `mobile/pubspec.lock` & `FIX-P0-26` & prior worktrees (`5c22343`, `dc6929b`) untouched |

---

## 5. Remaining Limitations, `UNVERIFIED / BLOCKED` Scope & Cumulative Totals

- **Blocked (`BLOCKED`):**
  - `FIX-P0-26` remains **`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`** (untouched in `W5-B3`).
- **Unverified Environments (`UNVERIFIED`):**
  - **Physical Mobile Device GPU / Raster & Native Codec Profiling (`UNVERIFIED`):** Flutter frame rasterization (`Impeller` / `Skia`), physical-device thermal/memory profiling, and real hardware `ExoPlayer` / `AVPlayer` `.m4a` playback were NOT measured on physical Android/iOS devices (verified via static/widget/unit harnesses and byte-exact `ffprobe`/RGBA8888 math only; emulator/test results are never substituted for physical GPU/raster telemetry).
  - **Staging & Production Infrastructure (`UNVERIFIED`):** Applying migration `20261209000100_w5_b3_english_audio_m4a_paths.sql` to remote staging/production Supabase (verified locally on disposable PostgreSQL `17.11` across `42` migrations + `23/23` SQL suites), live Vercel CDN HTTP/2+Brotli + `/assets/*` `immutable` response headers, live Docker `supabase start` (`2` env-gated skips in `local_supabase_test.dart`), and real-network field CrUX/Web Vitals remain **`UNVERIFIED`**.
- **Cumulative Repository Totals:** **`99 / 121 FIXED_LOCAL`** (`27 P0`, `49 P1`, `23 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`21 / 121 OPEN`** (`0 P0`, `6 P1`, `7 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline **`49.28 / 100 (NO-GO)`** and total `121` findings preserved.
- **Stop Point:** `W5-B3` (`6 / 6 FIXED_LOCAL`) is complete. Execution stops cleanly before `W5-B4`.
