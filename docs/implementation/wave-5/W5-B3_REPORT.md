# BilimYo‘l Smart Edu — Wave 5 · Batch `W5-B3` Detailed Engineering Report

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch & Worktree:** `fix/wave-5-b3-performance-audio-optimization` @ `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_5_b3_performance_audio_optimization`
- **Starting Commit (`W5-B2` HEAD):** `dc6929beb0f4ed5f543a7ef025c79062d74b2500`
- **Implementation Commit:** `390e656` (`390e656bf7d798d8ba5d779764f295e43f583857`; `389` files changed, `+5,947 / -1,861`; separate documentation & tracker commit follows immediately)
- **Audit Baseline (`READ-ONLY`, untouched):** `5c22343b2246dedcee7866cd11931c48346cf65c` (`49.28 / 100`, `121` total findings)
- **Database Migrations & Lockfiles:** `42` migrations (`+1` forward idempotent audio-path migration `supabase/migrations/20261209000100_w5_b3_english_audio_m4a_paths.sql`); `package-lock.json` and `mobile/pubspec.lock` untouched (`0` new npm or pub packages)
- **Batch Scope (`6 / 6 FIXED_LOCAL`):** `FIX-P1-04`, `FIX-P1-52`, `FIX-P1-53`, `FIX-P2-27`, `FIX-P2-28`, `FIX-P2-29`
- **Non-Overlap Boundary (`FIX-P1-03` vs `FIX-P1-04`):** `W4-B3` (`4d7405c`) already remediated `FIX-P1-03` (daily study goal card binding & Mobile `recordSessionHeartbeat`); zero `FIX-P1-03` logic was re-implemented or double-counted in `W5-B3`.
- **Wave 5 Status:** **`17 / 22 FIXED_LOCAL`** (`W5-B1` `4/4` + `W5-B2` `7/7` + `W5-B3` `6/6` complete; stops cleanly before `W5-B4`)

---

## 1. Remediated Findings (`6 / 6 FIXED_LOCAL`, Commit `390e656`)

1. **`FIX-P1-04` (`PROD-06`, `P1`) — Auth Conversion Friction, Mobile 1-Click Demo Parity & `71`-File English `.wav → .m4a` Compression (`FIXED_LOCAL`)**
   - **Web `/register` 1-Click Demo Escape Hatch (`src/features/auth/RegisterView.tsx:13, 83-96`):**
     - Added the localized `"Namuna hisobi bilan kirish"` / `"Войти в демо-режим"` (`setDemoUser`) outline button + storage notice on `RegisterView.tsx` matching `LoginView.tsx:69-72`, eliminating the signup dead-end when email confirmation is delayed or Supabase is unreachable.
   - **Mobile `LoginScreen` 1-Click Demo Mode with Remote Config (`mobile/lib/features/auth/login_screen.dart:112-160, 382`):**
     - Removed the `!SupabaseConfig.hasRemoteConfiguration` suppression on `LoginScreen` (`line 382`) so 1-click Demo mode (`authRepo.isDemoModeAllowed`) is visible in non-production builds even when `--dart-define=SUPABASE_URL=...` is configured, while remaining strictly fail-closed (`false`) when `APP_ENV=production`.
     - Hardened `_submitLogin` and `_handleQuickDemo` (`lines 80-90, 120-129`) to invalidate `learningRemindersProvider` alongside `authSessionUserIdProvider`, `learnerStateNotifierProvider`, `dailyActivityProvider`, `knowledgeMapProvider`, `courseStateNotifierProvider`, `roadmapStateNotifierProvider`, `placementStateNotifierProvider`, and `lessonSessionNotifierProvider` for complete cross-session isolation.
   - **71-File English Audio Compression (`public/lesson-media/english/**/*.m4a`, `mobile/assets/lesson_media/english/**/*.m4a`, `content/english/*.json`, `mobile/lib/data/datasources/english/*.dart`, `src/data/datasources/english/flashcardCatalog.ts`, `supabase/migrations/20261209000100_w5_b3_english_audio_m4a_paths.sql`):**
     - Transcoded all `71` uncompressed PCM `.wav` English audio clips (`22,050 Hz` mono) to `64 kbps` AAC-LC `.m4a` (`ISO Media MP4A / ftyp M4A`), cutting per-platform audio payload from **`17,012,422 B` (`16.22 MiB`) to `3,561,920 B` (`3.40 MiB`, `-79.1%`; `-25.65 MiB` combined across Web + Mobile)** and removing all `71` `.wav` files on both platforms.
     - Updated canonical JSON schemas/manifests, Mobile Dart datasources, Web flashcard catalog, media validators (`scripts/prepare-english-media.mjs`, `scripts/validate-english-curriculum.mjs`, `scripts/verify-english-media.py`, `scripts/validate-all-curricula.mjs`), and added idempotent forward SQL migration `20261209000100_w5_b3_english_audio_m4a_paths.sql`.
   - **TDD `RED → GREEN` Evidence:** `src/__tests__/w5_b3_performance_audio_and_media.test.tsx` (`RED` `11/11` failed → `GREEN` `11/11` passed), `mobile/test/features/w5_b3_performance_audio_and_memory_test.dart` (`RED` `8/8` failed → `GREEN` `8/8` passed).

2. **`FIX-P1-52` (`PERF10-03`, `P1`) — Web Startup Bundle Splitting, Non-Blocking `ru` Boot, Lazy `katex`/`supabase`/`motion` & Zero-CLS Workspace Shell (`FIXED_LOCAL`)**
   - **Entry Chunk & HTTP/1.1 Waterfall Consolidation (`src/main.tsx`, `src/app/router/AppRouter.tsx`, `src/core/config/supabase.ts`, `src/core/context/AuthContext.tsx`, `src/core/preferences/productTour.ts`, `src/presentation/components/{LearningText,withMotionPreferences}.tsx`, `src/features/tour/ProductTourView.tsx`, `src/data/datasources/{lessons,stemLessons,roadmaps}.ts`, `src/data/datasources/english/roadmapNodes.ts`, `vite.config.ts`):**
     - Removed `framer-motion` from `ProductTourView.tsx` and lazy-loaded `ProductTourView`, `LoginView`, `RegisterView`, `ForgotPasswordView`, `ResetPasswordView`, `AuthCallbackView`, and `Navbar` in `AppRouter.tsx` (with zero-flicker `preloadProductTourIfInitialEntry()` only on cold `/` or `/tour`).
     - Converted `katex` (`76.65 KiB` gz), `@supabase/supabase-js` (`53.35 KiB` gz), `framer-motion` (`41.62 KiB` gz), and `canvas-confetti` (`4.20 KiB` gz) to true on-demand dynamic imports; updated `AuthContext.tsx` (`hasPersistedOrCallbackSupabaseAuth`) so cold anonymous/demo visitors do not download `vendor-supabase` until auth interaction or persisted `sb-*-auth-token` / callback params exist.
     - Split `stemLessons.ts` (`36.92 KiB` gz) and English `roadmapNodes.ts` out of `InMemoryLessonRepository.ts` / `InMemoryLearnerRepository.ts` so English journeys never download STEM lessons unless STEM is selected.
     - Consolidated shared shell modules into `app-shell` + `vendor-icons` in `vite.config.ts`, collapsing initial preloaded tags from `15` (`235.23 KiB` gz JS) to **`6` (`5` JS + `1` CSS = `141.89 KiB` gz JS, `-39.7%`, single HTTP/1.1 RTT wave)**.
   - **Non-Blocking Russian (`ru`) Boot & Parallel Workspace Hydration (`src/main.tsx:16-24`, `src/app/router/AppRouter.tsx:280-296`, `src/app/store/useCourseStore.ts:39-61`):**
     - Replaced `await preloadLanguage(getInitialLanguage()).finally(renderApp)` in `src/main.tsx` with immediate `createRoot().render()` + background `void preloadLanguage('ru')` (`useTranslation` reactive subscriber re-renders cleanly on load).
     - Parallelized `loadProfile()` and `loadCourses(profilePromise)` in `AppRouter.tsx` / `useCourseStore.ts` so `getProfile()` and `getAllCourses()` execute concurrently while preserving `profile.selectedCourseId` precedence.
   - **Workspace `<LazyNavbar>` CLS Reservation (`src/app/router/AppRouter.tsx:507`):**
     - Added `<header aria-hidden="true" className="h-[65px] w-full shrink-0 border-b border-hairline bg-paper/90" />` as the `<Suspense>` fallback for `<LazyNavbar>`, cutting Desktop workspace CLS from **`0.5913` to `0.0507` (`-91.4%`)** and Mobile Slow-4G workspace CLS from **`0.1293` to `0.0702`** (`8/8` routes now `< 0.1`).
   - **TDD `RED → GREEN` Evidence:** `src/__tests__/w5_b3_performance_audio_and_media.test.tsx`, `src/__tests__/W0B2BundleAnswerKeyIsolation.test.ts` (`6/6`), `tests/e2e/w5-b3-perf-benchmark.mjs`.

3. **`FIX-P1-53` (`PERF10-04`, `P1`) — Flutter Audio Focus Coordinator, Lazy On-Play Asset Decoding & Leaf `positionListenable` Updates (`FIXED_LOCAL`)**
   - **Singleton Exclusive Playback Focus (`mobile/lib/core/audio/lesson_audio_controller.dart:124-160`):**
     - Implemented `LessonAudioFocusCoordinator.instance.claimFocus(this)` / `releaseFocus(this)` across `JustAudioLessonController` and `FakeLessonAudioController` so starting playback on `FlashcardDeckWidget` automatically pauses `LessonMediaWidget` (and vice versa), eliminating simultaneous dual-audio collisions.
   - **Zero-Allocation `initState` Metadata Prep (`lesson_audio_controller.dart:184-190, 217-245, 325-350, 437-468`, `lesson_media_widget.dart:179`, `flashcard_deck_widget.dart`):**
     - Deferred `AudioPlayer()` construction and native `player.setAsset(...)` decoding until explicit `play()` / `replay()` via `prepareAsset(...)` (`prepareAssetLazy`), keeping native codec allocations at `0` when opening a lesson or flipping flashcards without tapping audio.
     - Preserved `_loadGeneration` race safety, `stop()` idle/ready semantics (`_isLazyPrepared`), `RouteAware` push/cover auto-pause (`didPushNext`), `AppLifecycleState` background pause, and `dispose()` cleanup.
   - **Leaf `ValueListenableBuilder<Duration>` Isolation (`lesson_audio_controller.dart:194-215`, `lesson_media_widget.dart:140-164, 520-585`, `flashcard_deck_widget.dart:152-176`):**
     - Exposed `positionListenable` (`ValueNotifier<Duration>`) and filtered card-level `stateStream` `setState()` to structural status/duration/speed/error transitions only, reducing full-card rebuilds during `5Hz` `positionStream` playback ticks from **`5/sec` to `0/sec`**.
   - **TDD `RED → GREEN` Evidence:** `mobile/test/features/w5_b3_performance_audio_and_memory_test.dart` (`20` & `15` `positionStream` ticks = `0` `AppCard` rebuilds; `0` `AudioPlayer` allocations on mount; mutual pause on overlapping `play()`).

4. **`FIX-P2-27` (`PERF10-05`, `P2`) — Web React Re-Render Isolation, Memoized KaTeX LRU Cache, `rAF` Scroll Coalescing & GPU Composited Progress (`FIXED_LOCAL`)**
   - **Memoized `AuthProvider` Context & `useShallow` Selectors (`src/core/context/AuthContext.tsx:1258-1295`, `DashboardView.tsx`, `RoadmapView.tsx`, `InteractiveLessonView.tsx`, `ReinforcementModal.tsx`, `YolchiAIChatView.tsx`):**
     - Wrapped `AuthProvider` value in `useMemo` and migrated multi-field Zustand store selectors across the 5 core workspace views to `useShallow`, preventing unrelated store slices (e.g., `textAnswer` typing) from re-rendering sibling views/cards.
   - **Memoized Node/Message Components & `256`-Entry KaTeX LRU Cache (`RoadmapView.tsx`, `YolchiMessageBubble.tsx`, `src/presentation/components/LearningText.tsx:12-38`):**
     - Extracted `React.memo` `RoadmapTimelineNodeItem` and memoized `YolchiMessageBubble`; added a `256`-entry LRU cache around `katex.renderToString` (`getKatexCacheSizeForTests` / `clearKatexCacheForTests`) so streaming token updates and quiz selections hit cached HTML in `O(1)` instead of re-parsing LaTeX ASTs.
   - **`requestAnimationFrame` Scroll Coalescing & GPU `scaleX()` (`YolchiAIChatView.tsx:96-120`, `AILessonGeneratingCard.tsx`, `DemoShowcaseView.tsx:418-455`, `ActiveLearningTracker.ts`):**
     - Coalesced streaming chat auto-scroll (`scrollHeight` layout read) behind a single `requestAnimationFrame` gate per frame, replaced `AILessonGeneratingCard` `120ms` React state ticks and `DemoShowcaseView` `60fps` `style={{ left: ... }}` layout-thrashing animations with GPU-composited `transform: scaleX(...)` / `translate3d(...)`, and throttled `ActiveLearningTracker` activity writes cleanly.
   - **TDD `RED → GREEN` Evidence:** `src/__tests__/w5_b3_performance_audio_and_media.test.tsx`.

5. **`FIX-P2-28` (`PERF10-06`, `P2`) — Flutter `.select(...)` Keystroke Isolation, Sliver Virtualization, Zero-`saveLayer` `EdTechReveal`, `RepaintBoundary` & `CappedAssetImage` (`FIXED_LOCAL`)**
   - **Granular `ref.watch(...select)` & Keystroke Isolation (`interactive_lesson_screen.dart`, `roadmap_screen.dart`, `core_providers.dart`):**
     - Narrowed `InteractiveLessonScreen` and `RoadmapScreen` `ref.watch(...)` subscriptions with `.select(...)` and isolated free-text input state so typing `5+` characters triggers **`0` root `Scaffold` rebuilds**; enabled `.autoDispose` on route-scoped `knowledgeMapProvider`.
   - **Virtualized `CustomScrollView` + `SliverList.builder` & Static `AppCard` (`roadmap_screen.dart`, `app_card.dart`):**
     - Migrated `RoadmapScreen` from eager `SingleChildScrollView(Column)` to keyed `CustomScrollView` + `SliverList.builder` (with `_LiveScrollSyncSliver` preserving pre-`pump()` `Scrollable.ensureVisible` hit-testing), virtualizing all `37` offscreen `A2`–`C2` items on Frame 1; updated `AppCard` to render a plain `Container` (zero `AnimatedContainer` state/tickers) when `onTap == null`.
   - **Zero-`saveLayer` `EdTechReveal`, `4/4` `RepaintBoundary`s & DPR-Aware `CappedAssetImage` (`edtech_reveal.dart`, `yolchi_ai_mascot.dart`, `math_function_graph_widget.dart`, `audio_sim_wave_widget.dart`, `capped_asset_image.dart`, `welcome_screen.dart`, `lesson_media_widget.dart`, `flashcard_deck_widget.dart`):**
     - Rewrote `EdTechReveal` using a single `Interval`-driven `AnimationController` + `RepaintBoundary` + `FadeTransition` during active transitions (`0` `Opacity` `saveLayer` mid-animation, `0` pending `dart:async` `Timer`s).
     - Wrapped all `4` `CustomPaint` / animated waveform widgets (`YolchiAIMascot` ×2, `MathFunctionGraphWidget`, `AudioSimWaveWidget`) in `RepaintBoundary`.
     - Implemented `CappedAssetImage extends AssetImage` (`mobile/lib/core/widgets/capped_asset_image.dart`) using `dart:ui` `TargetImageSize(width: maxDecodeWidth)` (`clamp(240, 1080)`) across `WelcomeScreen`, `LessonMediaWidget`, and `FlashcardDeckWidget` so assets downscale on lower-DPR viewports without upscaling smaller intrinsic PNGs while preserving `is AssetImage` compatibility.
   - **TDD `RED → GREEN` Evidence:** `mobile/test/features/w5_b3_performance_audio_and_memory_test.dart`.

6. **`FIX-P2-29` (`PERF10-07`, `P2`) — Immutable `/assets/*` Caching, Lazy `/demo` Video, Explicit Image Dimensions, Avatar Compression & Dead Image Pruning (`FIXED_LOCAL`)**
   - **Immutable Hashed Asset Headers (`vercel.json`):**
     - Added `Cache-Control: public, max-age=31536000, immutable` for `/assets/(.*)` and excluded `/assets/`, `/images/`, `/fonts/`, `/lesson-media/`, and `/videos/` from the `max-age=0, must-revalidate` HTML rule and SPA `/index.html` rewrite.
   - **Lazy `/demo` Video & Explicit `width`/`height` + `loading="lazy"` + `decoding="async"` (`DemoShowcaseView.tsx`, `PitchShowcaseView.tsx`, `LessonMediaPlayer.tsx`, `FlashcardDeck.tsx`):**
     - Changed `/demo` `<video>` from eager `preload="auto"` to `preload="none"` (`width={1280} height={720}`), saving **`4.37 MiB`** of eager video transfer until the user switches to video mode (`Desktop` `/demo` media transfer holds at `270 KB` poster/shell, `Mobile` `/demo` media transfer = **`0 B`**).
     - Added explicit intrinsic `width`/`height`, `loading="lazy"`, and `decoding="async"` across all `5/5` `<img>` tags (`PitchShowcaseView` team cards, `LessonMediaPlayer`, `FlashcardDeck`).
   - **Avatar Downscaling (`-97.5%`) & `25`-File Dead `public/images/` Pruning (`public/images/`):**
     - Resized `public/images/team/{uktam,javohir,oybek}.jpg` to `160×160` progressive JPEG (`666,082 B` [`650.47 KiB`] → **`16,638 B` [`16.25 KiB`, `-97.5%`]**) and deleted all `25` unreferenced files in `public/images/` (including `9/11` byte-identical `demo_screens/*.png`), reducing `public/images/` from **`6,566,807 B` (`6.26 MiB`) to `16,638 B` (`16.25 KiB`, `-99.7%`)**.
   - **TDD `RED → GREEN` Evidence:** `src/__tests__/w5_b3_performance_audio_and_media.test.tsx`, `src/__tests__/LighthouseAndAgenticCompliance.test.ts`.

---

## 2. Before (`dc6929b`) vs After (`390e656`) Performance & Memory Benchmarks

### 2.1 Web Production Bundle & Asset Footprint

| Metric | Before (`W5-B2` `dc6929b`) | After (`W5-B3` `390e656`) | Delta |
|---|---:|---:|---:|
| Initial Preloaded Tag Count (`index.html`) | `15` (`14` JS + `1` CSS) | **`6` (`5` JS + `1` CSS)** | **`-9` tags (`1` HTTP/1.1 RTT wave)** |
| Initial Preloaded JS (Raw / Gzip / Brotli) | `808,271 B` / `240,872 B` (`235.23 KiB`) / `209,452 B` | **`467,500 B` / `145,291 B` (`141.89 KiB`) / `124,651 B`** | **`-39.7%` gzip (`-95.58 KB`)** |
| Initial Preloaded Total JS+CSS (Gzip / Brotli) | `265,491 B` (`259.27 KiB`) / `228,575 B` | **`169,968 B` (`165.98 KiB`) / `143,811 B`** | **`-36.0%` gzip (`-95.52 KB`)** |
| `vendor-katex` (`76.65 KiB` gz) in Entry / Non-Math | Eagerly bundled in entry | **`0 B` (lazy on formula render only)** | **`-100%` on non-formula routes** |
| `vendor-supabase` (`53.35 KiB` gz) on Cold Guest Boot | Eagerly preloaded & invoked | **`0 B` (loaded on auth/session only)** | **`-100%` on cold guest/demo boot** |
| `public/lesson-media/english` (`71` audio files) | `71` `.wav` = `17,012,422 B` (`16.22 MiB`) | **`71` `.m4a` = `3,561,920 B` (`3.40 MiB`)** | **`-79.1%` (`-13.45 MB`)** |
| `public/images/` Total (`team/` + dead screenshots) | `28` files = `6,566,807 B` (`6.26 MiB`) | **`3` files = `16,638 B` (`16.25 KiB`)** | **`-99.7%` (`-6.55 MB`)** |

### 2.2 Reproducible Chromium CDP Benchmark (`tests/e2e/w5-b3-perf-benchmark.mjs`, Playwright `1.59` + CDP)

Measured identically before (`dc6929b`) and after (`390e656`) across all 8 canonical routes + Russian cold boot under **Desktop (`1440×900`, unthrottled)** and **Mobile Slow-4G + 4× CPU (`375×812 @3x`, `400 Kbps` = `50 KB/s` download/upload, `400 ms` RTT, `4×` CPU slowdown)** over local HTTP/1.1 (`gzip`):

| Route & Profile | FCP Before → After | LCP Before → After | CLS Before → After | TBT Before → After | JS Transfer Before → After |
|---|---|---|---|---|---|
| **`tour_cold` (`/`) — Desktop** | `304ms → 264ms` | `464ms → 264ms` (`-43%`) | `0.0002 → 0.0000` | `43ms → 0ms` | `247.0 KB → 152.4 KB` (`-38.3%`) |
| **`tour_cold` (`/`) — Mobile Slow-4G** | `2352ms → 2520ms` | `2744ms → 2520ms` (`-224ms`) | `0.0005 → 0.0001` | `267ms → 0ms` (`-100%`) | `247.0 KB → 152.4 KB` (`-38.3%`) |
| **`welcome_landing` (`/`) — Desktop** | `232ms → 224ms` | `356ms → 256ms` (`-28%`) | `0.0496 → 0.0000` | `0ms → 0ms` | `247.0 KB → 147.7 KB` (`-40.2%`) |
| **`welcome_landing` (`/`) — Mobile Slow-4G** | `2216ms → 2292ms` | `2900ms → 2680ms` (`-220ms`) | **`0.0704 → 0.0000`** | `177ms → 0ms` (`-100%`) | `247.0 KB → 147.7 KB` (`-40.2%`) |
| **`pitch_showcase` (`/pitch`) — Desktop** | `252ms → 128ms` | `380ms → 180ms` (`-53%`) | `0.0000 → 0.0000` | `113ms → 0ms` | `277.9 KB → 164.3 KB` (`-40.9%`, media `666.9 KB → 17.4 KB`) |
| **`pitch_showcase` (`/pitch`) — Mobile Slow-4G** | `2284ms → 2028ms` | **`2736ms → 2028ms` (`< 2.5s`)** | `0.0002 → 0.0000` | `386ms → 661ms` | `277.9 KB → 164.3 KB` (`-40.9%`) |
| **`demo_showcase` (`/demo`) — Desktop** | `256ms → 132ms` | `312ms → 588ms` | `0.0000 → 0.0000` | `0ms → 0ms` | `261.3 KB → 198.7 KB` (`-24.0%`) |
| **`demo_showcase` (`/demo`) — Mobile Slow-4G** | `2464ms → 2024ms` | **`3216ms → 2392ms` (`< 2.5s`)** | `0.0127 → 0.0000` | `0ms → 0ms` | `261.3 KB → 198.7 KB` (`-24.0%`, media `0 B`) |
| **`dashboard_demo` (`/?view=dashboard`) — Desktop** | `236ms → 156ms` | `1564ms → 1408ms` | **`0.5913 → 0.0507`** | `0ms → 0ms` | `549.1 KB → 407.2 KB` (`-25.8%`) |
| **`dashboard_demo` (`/?view=dashboard`) — Mobile Slow-4G** | `2416ms → 2048ms` | **`6424ms → 5272ms` (`-1152ms`)** | **`0.1293 → 0.0702`** | `2ms → 98ms` | `549.1 KB → 407.2 KB` (`-25.8%`) |
| **`roadmap_eng_31nodes` (`/?view=roadmap`) — Desktop** | `248ms → 148ms` | `1060ms → 772ms` (`-27%`) | **`0.5913 → 0.0546`** | `0ms → 2ms` | `664.3 KB → 474.1 KB` (`-28.6%`) |
| **`roadmap_eng_31nodes` (`/?view=roadmap`) — Mobile Slow-4G** | `2140ms → 2048ms` | **`6740ms → 5096ms` (`-1644ms`)** | **`0.1293 → 0.0767`** | `202ms → 111ms` (`-45%`) | `649.3 KB → 464.3 KB` (`-28.5%`) |
| **`lesson_math_graph` (`lesson_math_functions_03`) — Desktop** | `288ms → 172ms` | `956ms → 796ms` (`-17%`) | `0.0171 → 0.0195` | `14ms → 0ms` | `647.4 KB → 577.5 KB` (`-10.8%`) |
| **`lesson_math_graph` (`lesson_math_functions_03`) — Mobile Slow-4G** | `2324ms → 2192ms` | **`6580ms → 5772ms` (`-808ms`)** | `0.0453 → 0.0512` | `334ms → 102ms` (`-69%`) | `647.4 KB → 577.5 KB` (`-10.8%`) |
| **`lesson_eng_audio_fc` (`lesson_eng_a1_m1_greetings`) — Desktop** | `264ms → 180ms` | `872ms → 792ms` (`-9%`) | `0.0216 → 0.0240` | `0ms → 0ms` | `647.4 KB → 500.2 KB` (`-22.7%`) |
| **`lesson_eng_audio_fc` (`lesson_eng_a1_m1_greetings`) — Mobile Slow-4G** | `2244ms → 2000ms` | **`6264ms → 5268ms` (`-996ms`)** | `0.0655 → 0.0686` | `120ms → 125ms` | `647.4 KB → 500.2 KB` (`-22.7%`, `0 B` `katex`) |
| **`welcome_landing_ru` (`/` w/ `ru`) — Mobile Slow-4G** | `2124ms → 2728ms` | `2656ms → 3120ms` | **`0.0707 → 0.0000`** | `51ms → 6ms` (`-88%`) | `247.0 KB → 164.7 KB` (`-33.3%`, non-blocking `ru`) |

- **Transparent Slow-4G `< 2.5s` Target Disclosure:**
  - Under strict Slow-4G (`400 Kbps` = `50,000 B/s`, `400 ms` RTT, `4×` CPU) over local HTTP/1.1 (`gzip`, without CDN HTTP/2+Brotli): **`8/8` routes achieve `FCP <= 2.52s` (`2,000–2,520ms`)**, **`8/8` routes pass Core Web Vitals `CLS < 0.1` (`0.0000–0.0767`)**, and **`2/8` routes achieve `LCP < 2.5s` outright** (`/pitch` `2,028ms`, `/demo` `2,392ms`), with `/` `tour_cold` at `2,520ms` (`+20ms`) and `welcome_landing` at `2,680ms` (`FCP 2,292ms`).
  - The 4 offline Demo workspace deep-links (`dashboard_demo` `5,272ms`, `roadmap_eng_31nodes` `5,096ms`, `lesson_eng_audio_fc` `5,268ms`, `lesson_math_graph` `5,772ms`) improved by **`808–1,644 ms` (`-12%` to `-24%`)** and `-10.8%` to `-28.5%` JS transfer, but remain physically bounded above `2.5s` on a `50 KB/s` + `400 ms` RTT link because client-side offline Demo mode must transfer and hydrate `InMemory*Repository` + full CEFR/STEM curriculum JSON (`407–577 KB` gzipped across 3 dynamic-import RTT waves) before painting final data-bound workspace cards (whereas shell `FCP` renders at `2,000–2,192ms < 2.5s`). Eliminating the remaining Demo JSON transfer requires server-driven pagination/SSR or CDN Brotli+HTTP/3 in future deployment waves.

### 2.3 Flutter Asset Size, Audio Allocation & Decoded RGBA8888 Memory Audit

| Metric | Before (`W5-B2` `dc6929b`) | After (`W5-B3` `390e656`) | Delta |
|---|---:|---:|---:|
| Bundled English Audio (`mobile/assets/lesson_media/english`) | `71` `.wav` = `17,012,422 B` (`16.22 MiB`; `19.38 MiB` in Stage 10 audit) | **`71` `.m4a` = `3,561,920 B` (`3.40 MiB`)** | **`-79.1%` (`-13.45 MB`)** |
| Native `AudioPlayer`s Allocated on Lesson / Flashcard Mount | `1–2` eager `AudioPlayer`s + immediate WAV decode | **`0` until user taps Play (`prepareAssetLazy`)** | **`-100%` idle native players** |
| Simultaneous Active `AudioPlayer`s | `2` (lesson + flashcard overlap) | **`<= 1` (`LessonAudioFocusCoordinator`)** | **Zero dual-audio overlap** |
| Full-Card `setState()` Rebuilds on `5Hz` `positionStream` | `5 rebuilds/sec` per active card | **`0 rebuilds/sec` (`ValueListenableBuilder<Duration>`)** | **`-100%` card rebuild churn** |
| `RoadmapScreen` (`course_eng_01`) Initial Frame Build | `56` items + `60–120` `AnimatedContainer`/`EdTechReveal` tickers | **Keyed `CustomScrollView` + `SliverList.builder` (`37` `A2`–`C2` items unbuilt on Frame 1; `0` static `AppCard` `AnimatedContainer`s)** | **`~66%` offscreen items virtualized** |
| `18` Bundled PNGs Decoded RGBA8888 (`360dp @ 1.5x` = `540px` cap via `CappedAssetImage`) | `33,546,240 B` (`31.99 MiB`) if all decoded at full `800×600` / `768×515` | **`15,721,920 B` (`14.99 MiB`) across all `18` (`~0.83–0.88 MiB` per active screen image)** | **`-53.1%` at `540px` (`0` upscaling above intrinsic `768`/`800px`)** |

---

## 3. Independent 3-Track Review Verdicts

All three required review tracks were executed against the complete W5-B3 diff, with every finding fixed before Commit 1 (`390e656`) and re-verified `GREEN`:
1. **Track 1 — Code Reviewer (`APPROVE`):** Verified Clean Architecture layer boundaries (`0` domain→data/presentation or feature→data leaks; `CappedAssetImage` placed in `core/widgets/`, `roadmapNodes.ts` & `stemLessons.ts` in `data/datasources/`), `W0-B2` answer-key bundle isolation (`6/6` passed after fixing Rolldown `minSize` chunk merging so `lessons-stem` never enters preloads), `W0-B3` / `W4-B2` auth & recovery isolation, and idempotent SQL `.wav → .m4a` migration syntax.
2. **Track 2 — Performance Reviewer (`APPROVE`):** Caught the initial Vite/Rolldown `37`-micro-chunk HTTP/1.1 RTT regression on Slow-4G (`LCP` `3.46s` / `7.43s` due to `7` sequential `400ms` RTT waves) and resolved it via `app-shell` + `vendor-icons` chunk grouping (`37 → 6` initial tags, cutting Slow-4G `LCP` to `2.03–2.68s` on public routes and `5.10–5.77s` on demo workspace routes); verified `0` `Opacity` `saveLayer` mid-animation in `EdTechReveal`, `0` keystroke `Scaffold` rebuilds, and `0` `positionStream` card rebuilds.
3. **Track 3 — Adversarial Challenger (`APPROVE`):** Audited race/cancellation/dispose/navigation edge cases: fixed `AuthContext` + `AppRouter` cold-boot race under `w4-b2-auth-callback-switch.mjs` (`DOMContentLoaded` `Skip` visibility), removed `dart:async` `Timer` in `EdTechReveal` (`0` pending timers on abrupt unmount), separated `_isLazyPrepared` from failed `loadAsset` in `JustAudioLessonController.stop()`, added `learningRemindersProvider` invalidation in `LoginScreen._submitLogin` & `_handleQuickDemo`, and added `onDone: notifier.dispose` on fallback `LessonAudioController` position bridges.

---

## 4. Final Post-Review Verification Matrix

| Layer | Exact Command / Gate | Exit Code | Verified Result & Counts |
|---|---|---|---|
| **Web Typecheck & Lint** | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` | `0` / `0` / `0` | `0` TS errors (`tsc -b` & `tsconfig.test.json`); `0` lint errors (`9` pre-existing `react(only-export-components)` warnings across `282` files) |
| **Web Full Vitest** | `npm test` | `0` | **`82/82` test files, `556/556` tests passed (`0` failed)**, incl. **`11/11`** `w5_b3_performance_audio_and_media.test.tsx` & **`6/6`** `W0B2BundleAnswerKeyIsolation.test.ts` |
| **Web Production Build** | `npm run build` | `0` | `2411` modules transformed (`0` errors); `6` initial preloaded assets (`141.89 KiB` gz JS) |
| **Web Playwright E2E** | `npm run test:e2e` | `0` | **All Playwright E2E suites passed** (`product-tour.mjs` `42/42`, `journey.mjs` `88` assertions, `pitch-chatbot.mjs`, `w5-b1-a11y-contrast-chrome.mjs` `24/24`, `w5-b2-a11y-mobile-ux.mjs`, `pilot-knowledge-map.mjs`, `w4-b2-auth-callback-switch.mjs` Scenarios A/B/C) |
| **Web Slow-4G Benchmark** | `node tests/e2e/w5-b3-perf-benchmark.mjs` | `0` | Uncontended Desktop + Mobile Slow-4G (`400 Kbps`, `400ms` RTT, `4×` CPU) CDP benchmark across all `8` routes + `ru` boot |
| **Flutter Static Analysis** | `flutter analyze --no-pub --fatal-infos` | `0` | **`No issues found!`** |
| **Flutter Full Suite** | `flutter test --no-pub -j 4` (+ post-Challenger `w5_b3` & `w0_b3` re-run) | `0` | **`687` passed, `2` pre-existing env-gated skips (`local_supabase_test.dart`), `0` failed**, incl. **`8/8`** `w5_b3_performance_audio_and_memory_test.dart` & **`15/15`** `w0_b3_account_isolation_and_secure_storage_test.dart` |
| **Deno Edge Function** | `deno check --no-lock supabase/functions/yolchi-tutor/index.ts`, `deno test --no-lock --allow-env --allow-read supabase/functions/yolchi-tutor/` | `0` / `0` | Clean typecheck; **`46 passed \| 0 failed`** |
| **Curriculum & Media Validators** | `validate-english-curriculum.mjs`, `verify-english-media.py`, `validate-all-curricula.mjs` | `0` / `0` / `0` | All `71` `.m4a` audio assets (`ftyp` + RMS/peak/duration), `15` lesson PNGs, `33` English + `25` STEM lessons verified (`0` regressions) |
| **Hygiene & Boundaries** | `git diff --check`, lockfile & worktree check | `0` | `0` whitespace errors, `0` secrets/`.env` diffs, `package-lock.json` & `mobile/pubspec.lock` & `FIX-P0-26` & prior worktrees (`5c22343`, `dc6929b`) untouched |

---

## 5. Remaining Limitations, `UNVERIFIED / BLOCKED` Scope & Cumulative Totals

- **Blocked (`BLOCKED`):**
  - `FIX-P0-26` remains **`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`** (untouched in `W5-B3`).
- **Unverified Environments (`UNVERIFIED`):**
  - **Physical Mobile Device GPU / Raster & Native Codec Profiling (`UNVERIFIED`):** Flutter frame rasterization (`Impeller` / `Skia`), physical-device thermal/memory profiling, and real hardware `ExoPlayer` / `AVPlayer` `.m4a` playback were NOT measured on physical Android/iOS devices (verified via static/widget/unit harnesses and byte-exact `ffprobe`/RGBA8888 math only; emulator/test results are never substituted for physical GPU/raster telemetry).
  - **Staging & Production Infrastructure (`UNVERIFIED`):** Applying migration `20261209000100_w5_b3_english_audio_m4a_paths.sql` to staging/production Supabase (and disposable PG17 SQL runner, not re-run in this batch), live Vercel CDN HTTP/2+Brotli + `/assets/*` `immutable` response headers, live Docker `supabase start` (`2` env-gated skips in `local_supabase_test.dart`), and real-network field CrUX/Web Vitals remain **`UNVERIFIED`**.
- **Cumulative Repository Totals:** **`99 / 121 FIXED_LOCAL`** (`27 P0`, `49 P1`, `23 P2`, `0 P3`), **`1 / 121 BLOCKED`** (`FIX-P0-26`), **`21 / 121 OPEN`** (`0 P0`, `6 P1`, `7 P2`, `8 P3`), `0 VERIFIED_STAGING`, `0 VERIFIED_PRODUCTION`. Baseline **`49.28 / 100 (NO-GO)`** and total `121` findings preserved.
- **Stop Point:** `W5-B3` (`6 / 6 FIXED_LOCAL`) is complete. Execution stops cleanly before `W5-B4`.
