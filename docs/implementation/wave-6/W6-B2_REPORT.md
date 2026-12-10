# Wave 6 · Batch `W6-B2` — Mobile Store Compliance, Apple Platform Readiness, Stable SDK & `min_supported_build` Force-Update Gate (`FIX-P1-54`)

- **Repository:** `PirimovUktam/bilimyol-smart-edu`
- **Branch:** `fix/wave-6-b2-apple-platform-readiness`
- **Worktree:** `C:\Users\user\.gemini\antigravity\worktrees\Bilimyol\fix_wave_6_b2_apple_platform_readiness`
- **Base Branch / SHA:** `fix/wave-6-b1-product-integrity` @ `df75b8a1f450b1ee71bf0d3269a99070c9dbef2f` *(code verified by live 6/6 GitHub Actions CI Run [`#48014772746`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48014772746) on `43b8bbcbcbd35ae44a4c83c17d53d1f0b6a643f4`, Draft PR [`#18`](https://github.com/PirimovUktam/bilimyol-smart-edu/pull/18) — unmerged)*
- **Baseline Audit Commit (`READ-ONLY`):** `5c22343b2246dedcee7866cd11931c48346cf65c`
- **Baseline Composite Score (Preserved):** **`49.28 / 100` (`NO-GO`)** — *not inflated prior to full cross-wave remediation and staging/production verification.*
- **Canonical Scope:** **`FIX-P1-54` (`REL10-01`, `P1`, `EV-069`)** — strictly scoped; zero unrelated files or historical migrations `#1..#43` touched.
- **Code Commits:**
  1. `5bb0a6b987a9da4988145ffbe03b313d303210d5` — `feat(w6-b2): remediate FIX-P1-54 iOS privacy manifest, stable SDK pin, AAB/iOS CI, and min_supported_build gate` (`23` files, `+1,881 / -29`)
  2. `74215c7211ad576e150058de74209073980234e4` — `fix(w6-b2): address all Round 1 review findings (3.47.9 lock parity, jarsigner AAB check, SQL-Dart URL parity, sticky force-update gate)` (`20` files, `+701 / -151`)
- **Batch Verdict:** **`FIXED_LOCAL`** *(unanimous **`3 / 3 APPROVE`** independent Round 2 review; real Apple signing credentials and Universal Links/App Links `.well-known` certs remain honestly **`BLOCKED` / `UNVERIFIED`** as documented in §3).*
- **Round 3 (live CI, Draft PR [`#19`](https://github.com/PirimovUktam/bilimyol-smart-edu/pull/19)):** **W6-B2 integration verification `GREEN`** — GitHub Actions Run [`#48130935720`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720) on `6608b433fb7f93f8d4a124d7530452d740484b2e`: `7 / 7` jobs `success`, including the real `macos-latest` unsigned iOS release build. `mobile-release` only passed its credential gate (`BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`); `FIX-P0-26` stays `BLOCKED`. See §7.

---

## 1. Before vs After — `FIX-P1-54` (`REL10-01`)

| Sub-Requirement | Before (`df75b8a`) | After (`74215c7`) |
|---|---|---|
| **iOS Privacy Manifest (`ITMS-91053`)** | Missing (`0` `.xcprivacy` files in `mobile/ios/`) — guaranteed App Store auto-reject | Added valid Apple XML plist [PrivacyInfo.xcprivacy](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/ios/Runner/PrivacyInfo.xcprivacy) (`NSPrivacyTracking=false`, `NSPrivacyTrackingDomains=[]`, 4 non-tracking app-functionality data types, `NSPrivacyAccessedAPICategoryUserDefaults` `CA92.1` + `NSPrivacyAccessedAPICategoryFileTimestamp` `C617.1`), registered across all 4 Xcode sections (`PBXBuildFile`, `PBXFileReference` `text.xml`, `Runner` `PBXGroup`, `PBXResourcesBuildPhase`) in [project.pbxproj](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/ios/Runner.xcodeproj/project.pbxproj). |
| **iOS Export Compliance & Release Signing Hygiene** | `ITSAppUsesNonExemptEncryption` absent; `CFBundleName = bilimyol_mobile`; `Release` config used `"iPhone Developer"` | Added `<key>ITSAppUsesNonExemptEncryption</key><false/>` & `CFBundleName = BilimYol` in [Info.plist](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/ios/Runner/Info.plist); switched `Release` `CODE_SIGN_IDENTITY[sdk=iphoneos*]` to `"Apple Distribution"` (`project.pbxproj:530`); added optional gitignored `#include? "Signing.xcconfig"` in [Release.xcconfig](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/ios/Flutter/Release.xcconfig) (with `[config=Release]` note for shared `Profile` config) & ignored `Flutter/Signing.xcconfig` in [mobile/ios/.gitignore](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/ios/.gitignore). **Zero fabricated `DEVELOPMENT_TEAM`.** |
| **Bundle / App / Scheme ID Parity & Metadata** | `pubspec.yaml` placeholder `"A new Flutter project."` (Android `applicationId` / iOS `PRODUCT_BUNDLE_IDENTIFIER` / URI schemes previously unified to `uz.bilimyol.mobile` in `W0-B3`/`W0-B4`) | Updated `pubspec.yaml` description to `"BilimYo‘l Smart Edu — moslashuvchan ta’lim mobil ilovasi."`; verified unified `uz.bilimyol.mobile` across Android `applicationId`, iOS `PRODUCT_BUNDLE_IDENTIFIER` (`.RunnerTests` for tests), Android & iOS URL schemes (preserving `namespace = "uz.bilimyol.bilimyol_mobile"` per `W0B4ReleasePipelineAndSecurity.test.ts:98`); added Android 11+ `<queries>` `ACTION_VIEW` `https` intent in [AndroidManifest.xml](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/android/app/src/main/AndroidManifest.xml). |
| **Beta Flutter SDK Pin & `?` Null-Aware Elements** | `pubspec.yaml` `sdk: ^3.13.0-103.1.beta`, `ci.yml` `3.45.0-0.1.pre` (`channel: beta`), **`25`** `?` null-aware elements (`23` in `mobile/lib`, `2` in `mobile/test`) | Replaced all **`25`** `?` null-aware elements (`10` line-leading list + `13` inline/map in `mobile/lib` + `2` in `mobile/test`) with classic `if (x != null)` and disabled `use_null_aware_elements` in [analysis_options.yaml](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/analysis_options.yaml). Updated [pubspec.yaml](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/pubspec.yaml) to `sdk: ^3.12.0` + `flutter: ">=3.44.0"`, promoted already-locked `url_launcher: ^6.3.2` to direct dep, upgraded only `meta` (`1.18.2 -> 1.19.0`) & `vector_math` (`2.3.0 -> 2.4.4`) in [pubspec.lock](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/pubspec.lock) (`18/18` Flutter `3.47.9` stable SDK parity), pinned all 4 CI Flutter jobs in [ci.yml](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/.github/workflows/ci.yml) to `'3.47.9'` (`channel: stable`), and updated [mobile/README.md](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/README.md). |
| **CI Store Artifacts (`.aab` & unsigned iOS)** | Only `.apk` built in `mobile-release`; `0` `.aab` build; `0` iOS build job | Added obfuscated `flutter build appbundle --release` (`APP_VERSION_NAME`/`APP_BUILD_NUMBER` parsed from `pubspec.yaml`), cryptographic `jarsigner -verify` (`^jar verified\.$` + reject `unsigned`, self-signed Play upload keystore compatible!) + `keytool -printcert` (`Owner:` required, reject `Not a signed jar file` & `Android Debug`), `bilimyol-mobile-release-aab` upload on `push` to `main`, `$RUNNER_TEMP/debug-info-aab` cleanup in `if: always()`. Added secret-free `mobile-ios-build` job (`macos-latest`, `plutil -lint`, `--enforce-lockfile`, `flutter build ios --release --no-codesign`, `Runner.app/PrivacyInfo.xcprivacy` + `CFBundleIdentifier == uz.bilimyol.mobile` + `ITSAppUsesNonExemptEncryption == false` checks). All `21/21` `uses:` remain 40-char SHA-pinned with `persist-credentials: false`. |
| **`min_supported_build` Force-Update Gate** | Completely absent (`0` SQL table/RPC, `0` Flutter gate UI) | Added forward-only idempotent migration `#44` [20261211000100_w6_b2_app_min_supported_build.sql](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/supabase/migrations/20261211000100_w6_b2_app_min_supported_build.sql) (`public.app_client_config`, `FORCE ROW LEVEL SECURITY`, `anon` read-only `SELECT`, InitPlan `(SELECT public.is_admin())` write policies, `\A...\Z` regex `store_url` allowlist for `play.google.com`/`apps.apple.com`/`(www.)?bilimyol.uz`, monotonic `clock_timestamp()` trigger, `SECURITY DEFINER` `public.get_app_client_config(TEXT)` with `search_path = ''`, `lock_timeout = '3s'`, `statement_timeout = '5s'`, `char_length <= 32` guard, `NOTIFY pgrst, 'reload schema';`) + Flutter [app_version_config.dart](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/lib/core/config/app_version_config.dart) (1:1 SQL regex parity, strict finite positive int parsing, `isAuthoritative`), [app_version_gate_service.dart](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/lib/data/services/app_version_gate_service.dart), `AppVersionGateNotifier` ([core_providers.dart](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/lib/app/providers/core_providers.dart) — offline cold-boot fail-open, re-check on auth/init recovery & `AppLifecycleState.resumed`, sticky confirmed `forceUpdateRequired` rejecting Airplane Mode Retry bypass), bilingual `uz`/`ru` [force_update_screen.dart](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/lib/core/widgets/force_update_screen.dart) (`320×568 @ 2.0x` dark-mode safe, `url_launcher` + guarded clipboard fallback), wrapped in a dedicated single-page `Navigator` (`ModalRoute` + `Overlay` active for `PopScope(canPop: false)`) in [app.dart](file:///C:/Users/user/.gemini/antigravity/worktrees/Bilimyol/fix_wave_6_b2_apple_platform_readiness/mobile/lib/app/app.dart). |

---

## 2. Changed Files (`df75b8a..74215c7`)

- **CI / Workflow:** `.github/workflows/ci.yml`
- **iOS / Apple Platform:** `mobile/ios/Runner/PrivacyInfo.xcprivacy` *(new)*, `mobile/ios/Runner/Info.plist`, `mobile/ios/Runner.xcodeproj/project.pbxproj`, `mobile/ios/Flutter/Release.xcconfig`, `mobile/ios/.gitignore`
- **Android / Mobile Metadata:** `mobile/android/app/src/main/AndroidManifest.xml`, `mobile/pubspec.yaml`, `mobile/pubspec.lock`, `mobile/analysis_options.yaml`, `mobile/README.md`
- **Flutter Force-Update Gate & Null-Aware Cleanup:** `mobile/lib/core/config/app_version_config.dart` *(new)*, `mobile/lib/data/services/app_version_gate_service.dart` *(new)*, `mobile/lib/core/widgets/force_update_screen.dart` *(new)*, `mobile/lib/app/app.dart`, `mobile/lib/app/providers.dart`, `mobile/lib/app/providers/core_providers.dart`, `mobile/lib/core/l10n/app_strings.dart`, `mobile/lib/core/widgets/learning_text_widget.dart`, `mobile/lib/app/providers/lesson_session_providers.dart`, `mobile/lib/app/providers/roadmap_providers.dart`, `mobile/lib/data/services/demo_ai_tutor_service.dart`, `mobile/lib/features/ai_tutor/ai_tutor_screen.dart`, `mobile/lib/features/onboarding/onboarding_screen.dart`, `mobile/lib/features/placement/placement_test_screen.dart`
- **Database Migration #44:** `supabase/migrations/20261211000100_w6_b2_app_min_supported_build.sql` *(new; migrations `#1..#43` untouched)*
- **Regression Tests:** `src/__tests__/W6B2StoreReadinessContract.test.ts` *(new)*, `mobile/test/w6_b2_store_readiness_and_force_update_test.dart` *(new)*, `mobile/test/features/w0_b3_account_isolation_and_secure_storage_test.dart`, `supabase/tests/w6_b2_app_min_supported_build_regression.sql` *(new)*
- **Documentation (separate commit):** `docs/implementation/wave-6/W6-B2_REPORT.md`, `docs/implementation/REMEDIATION_PROGRESS.md`

---

## 3. Honest iOS Signing, Universal Links / App Links & Unverified / Blocked Status

No credentials, Team IDs, certificates, or keystore fingerprints were fabricated or committed.

| Surface | Status | Exact Reason & Activation Procedure |
|---|---|---|
| **Apple `DEVELOPMENT_TEAM`, Distribution Cert & Provisioning Profile** | **`BLOCKED`** *(external credentials)* | Requires real Apple Developer Program account (`10`-char Team ID, Apple Distribution `.p12`, App Store Connect profile for `uz.bilimyol.mobile`). Provide via gitignored `mobile/ios/Flutter/Signing.xcconfig` (scope manual overrides with `[config=Release]`) or CI `xcodebuild` export options outside version control. |
| **iOS Universal Links (`public/.well-known/apple-app-site-association`)** | **`BLOCKED`** *(external Apple Team ID)* | Deliberately **NOT** published in `public/.well-known/` with a fake `<TEAMID>.uz.bilimyol.mobile` placeholder (only valid `agent-card.json` and `ard.json` exist). Once real Team ID exists, publish `application/json` AASA matching `/callback`, `/auth/callback`, `/reset-password` and add `applinks:bilimyol.uz` to `Runner.entitlements`. |
| **Android App Links (`public/.well-known/assetlinks.json`)** | **`BLOCKED`** *(external keystore SHA-256; `FIX-P0-26`)* | Deliberately **NOT** published in `public/.well-known/` with a fake certificate fingerprint. Extract real SHA-256 from the production Play App Signing certificate (`FIX-P0-26`) before publishing. |
| **Local macOS / Xcode `flutter build ios --release --no-codesign`** | **`UNVERIFIED` locally** *(Windows host)*; **`VERIFIED` on GitHub `macos-latest` runner** (Round 3, §7.5) | Host OS is Windows (no macOS/Xcode/`plutil`). Verified structurally via Python `plistlib`, balanced `project.pbxproj` parser (`62` unique UUIDs, `0` duplicates), and SwiftPM iOS deployment-target audit (`.iOS("12.0")`–`13.0`). Live unsigned compilation passed in Run [`#48130935720`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720/job/147710568428) (`Runner.app` `33.2MB`). |
| **Live GitHub Actions CI for `W6-B2` (`Flutter 3.47.9` `stable`)** | **`GREEN`** *(Round 3, Draft PR `#19`)* | Run [`#48130935720`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720) on `6608b43`: `7/7` jobs `success`. See §7. |
| **Production Android Release Keystore (`FIX-P0-26`)** | **`BLOCKED`** *(unchanged from `W0-B4`)* | Missing `ANDROID_KEYSTORE_*` / `SUPABASE_*` GitHub Secrets. Local Gradle release build fails closed without keystore; ephemeral `$env:TEMP` QA keystore `.aab` dry-run succeeded (`69.41 MB`) and was deleted immediately. |
| **Third-Party Crash Reporting SDK (Sentry / Crashlytics)** | **`UNVERIFIED` / external vendor** | Local `FlutterError.onError`, `PlatformDispatcher.instance.onError`, and `ErrorWidget.builder` hooks are already active (`FIX-P1-36`, `global_error_boundary.dart`). Third-party DSN / Firebase project credentials are not fabricated. |

---

## 4. Verification Evidence (Fresh Command Outputs)

| Gate | Command / Scope | Result |
|---|---|---|
| **Web Typecheck & Lint** | `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` (`oxlint --deny-warnings`) | **`PASS`** (`0` errors, `0` warnings across `304` files) |
| **Web / Contract Vitest** | `W6B2StoreReadinessContract` (`6/6`), `W0B4ReleasePipelineAndSecurity` (`6/6`), `w6_b1_ci_and_test_integrity` (`22/22`) | **`PASS`** (**`34 / 34`**) |
| **Workflow Lint** | SHA-256 verified `actionlint v1.7.12` on `.github/workflows/ci.yml` | **`PASS`** (`EXIT=0`) |
| **iOS Plist & Xcode Project** | Python `plistlib.loads` (`Info.plist`, `PrivacyInfo.xcprivacy`) + `project.pbxproj` brace/UUID audit | **`PASS`** (`62` unique UUIDs, `0` duplicates, `0` syntax errors) |
| **Flutter `3.47.9` Lockfile Parity** | Python check vs tag `3.47.9` (`flutter`/`flutter_test`/`flutter_localizations`) + `flutter pub get --offline --enforce-lockfile` | **`PASS`** (`18 / 18` match, `EXIT=0`, `@Deprecated` `583 == 583`) |
| **Flutter Static Analysis** | `flutter analyze --no-pub --fatal-infos` | **`PASS`** (`No issues found!`) |
| **Flutter Tests & LCOV Floor** | Full suite (`740` + `w6_b2` fix `11/11`, `2` opt-in offline skips) + `check-lcov-floor.mjs 87` | **`PASS`** (**`87.90%`** — `18,717 / 21,294` lines across `119` files) |
| **PostgreSQL `17.11` Dual-Posture** | `44/44` migrations × 2 (`cloud_default`, `legacy_grants`), `#44` `2x` idempotency (`7:9` preserved), `25/25` SQL suites × 2 | **`PASS`** (**`50 / 50`** runs, cluster stopped & `pgdata` removed) |
| **Android Fail-Closed Gate** | `flutter build appbundle --release --no-pub` (no keystore) | **`PASS`** (`EXIT=1`, `BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`) |
| **Android Release `.aab` Dry-Run** | Ephemeral `$env:TEMP` PKCS12 keystore (`CN=BilimYol Local QA Verification`), R8 + `--obfuscate` + `--dart-define-from-file` | **`PASS`** (`app-release.aab` `69.41 MB`, `Android Debug = False`, keystore & `build/` deleted) |
| **`jarsigner -verify` Matrix** | OpenJDK `21.0.12.1` empirical check on self-signed / unsigned / partially signed / tampered archives | **`PASS`** (`-strict` exits `4` on self-signed; plain `jarsigner -verify` + `^jar verified\.$` + `!unsigned` accepts self-signed and rejects unsigned/partial/tampered) |

> **Manual release override note:** Because `AppVersionConfig.currentBuildNumber` reads `int.fromEnvironment('APP_BUILD_NUMBER', defaultValue: 1)` (automatically populated from `pubspec.yaml` by CI `mobile-release`), any manual `flutter build appbundle --build-number=N` or `flutter build ipa --build-number=N` must pass the matching `--dart-define=APP_BUILD_NUMBER=N`.

---

## 5. Independent 3-Track Review Trail (`3 / 3 APPROVE`)

| Reviewer Track | Subagent ID | Round 1 (`5bb0a6b`) | Round 2 Final (`74215c7`) |
|---|---|---|---|
| **Reviewer A — Architecture** (`code-reviewer`) | `99468ee8-0f78-4b4a-81cb-2c5fa22a4d9a` | `REQUEST_CHANGES` (`1` Crit, `3` Maj, `7` Min) | **`APPROVE`** (`0` Crit, `0` Maj — all `11/11` R1 items `ADDRESSED`) |
| **Reviewer B — Security & Spec** (`spec-reviewer`) | `7a7fcedc-77d6-4ad7-993f-5a791d76f17c` | `REQUEST_CHANGES` (`0` Crit, `2` Maj, `5` Min) | **`APPROVE`** (`0` Crit, `0` Maj — all `7/7` R1 items `ADDRESSED`) |
| **Reviewer C — Adversarial QA** (`final-reviewer`) | `b8552bb9-2cbc-44d4-83d4-340685dcd81b` | `REQUEST_CHANGES` (`0` Crit, `2` Maj, `7` Min) | **`APPROVE`** (`0` Crit, `0` Maj — all `9/9` R1 items `ADDRESSED`) |

*Key defects caught & fixed before push:* `pubspec.lock` 5-package exact pin mismatch against `3.44.9` (resolved cleanly via `3.47.9` `stable` + `meta 1.19.0` & `vector_math 2.4.4`), `keytool -printcert -jarfile` silent exit-`0` on unsigned `.aab` (resolved via `jarsigner -verify` compatible with self-signed Google Play upload keystores), 8 SQL↔Dart `store_url` parity divergences, Airplane Mode Retry bypass on confirmed `ForceUpdateScreen`, offline cold-boot one-shot lock miss (re-check on auth recovery & `AppLifecycleState.resumed`), dead `PopScope` above `Router` (dedicated single-page `Navigator` providing `ModalRoute` & `Overlay`), and 15 residual inline/map `?` null-aware elements (`13` `mobile/lib`, `2` `mobile/test`).

---

## 6. Updated Canonical 121-Finding Statistics

- **`108 / 121` `FIXED_LOCAL`** (`27 P0`, `54 P1`, `27 P2`, `0 P3`) — `+1` (`FIX-P1-54`)
- **`1 / 121` `BLOCKED`** (`FIX-P0-26` — `RELEASE SIGNING CREDENTIALS MISSING`)
- **`12 / 121` `OPEN`** (`0 P0`, `1 P1` [`FIX-P1-13`], `3 P2` [`FIX-P2-07`, `FIX-P2-24`, `FIX-P2-25`], `8 P3` [`FIX-P3-01`..`FIX-P3-08`] — `W6-B3` `6`, `W6-B4` `6`)
- **`0 / 121` `VERIFIED_STAGING`**, **`0 / 121` `VERIFIED_PRODUCTION`**
- **Baseline Score:** **`49.28 / 100` (`NO-GO`)** preserved unchanged.
- **Next Batch:** **`W6-B3`** (`FIX-P1-13`, `FIX-P2-07`, `FIX-P2-24`, `FIX-P2-25`, `FIX-P3-06`, `FIX-P3-08`) — not started here.

---

## 7. Round 3 — Live CI Failures, Fixes and macOS iOS Build (Draft PR `#19`)

Draft PR [`#19`](https://github.com/PirimovUktam/bilimyol-smart-edu/pull/19) (`fix/wave-6-b2-apple-platform-readiness` → `fix/wave-6-b1-product-integrity`) is used only for integration CI. It is not merged. `main` (`d14bb6a70776ff13e037e6dbdd2fd3302b9a2083`) is untouched. No staging or production deploy was made, and no migration was applied to a staging or production database.

### 7.1 Previous failure — Run [`#48094345106`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48094345106) on `ed703c6`

| Job | Result | Root cause |
|---|---|---|
| `mobile-test` | `failure` | Flutter `3.47.9` (Dart `3.13.7`) analyzer `--fatal-infos` reported 3 × `unawaited_return_in_try_block`: `supabase_learner_repository.dart:1255:9` (`_submitServerAnswer`), `supabase_ai_tutor_service.dart:271:7` (`_fallbackService.explainMistake`), `:383:7` (`_fallbackService.generateLesson`). A future returned without `await` inside `try` lets its async error bypass `catch`. |
| `supabase-journey` | `failure` | First signup confirmation showed `Hisobni tasdiqlab bo‘lmadi` with **zero** backend `>=400` responses. Root cause: on `/callback`, `completeAuthCallback`'s authoritative `fetchProfile` was superseded by a newer same-account read (supabase-js `detectSessionInUrl` `INITIAL_SESSION` / `SIGNED_IN` listener or `initAuth`). `fetchProfile` returns `null` for a superseded read without an error, and the callback mapped that `null` to `reason: 'failed'`. The failure is order-dependent, so W6-B1 runs passed. |
| `web` | `cancelled` | Infrastructure: `apt-get install ffmpeg` on the new `ubuntu26/20261129.15` image took 38 min (15:30:55 → 16:09:05), so the job hit `timeout-minutes: 40`. Not a code defect; it did not recur. |
| `mobile-ios-build`, `mobile-release` | `skipped` | `needs: mobile-test`. |

### 7.2 Fixes (`ed703c6..6608b43`, fast-forward pushes only)

| Commit | Change |
|---|---|
| `1d8e294d58f279051fa0fc11ab51f72853cd8881` | Mobile: `return await` at the 3 analyzer sites; error mapping, demo-only deterministic fallback and remote no-fallback semantics unchanged. Optional `@visibleForTesting fallbackService` constructor seam. No lint disabled, no `ignore`. Flutter `3.47.9` `pub get` migration of `mobile/analysis_options.yaml` (excludes only `build/**` and the 6 platform host folders; `0` tracked `.dart` files there). New `mobile/test/features/w6_b2_async_try_error_handling_test.dart` (`10` tests). First web attempt: bounded profile re-read. |
| `37d8ce259df7e33df5f972c8c3defcbac97379e6` | Web: replaced the re-read loop (Adversarial QA `REQUEST_CHANGES`) with read ownership. `completeAuthCallback` claims `callbackProfileOwner` synchronously with `activeUserId`; same-account listener events and `initAuth` skip their competing read; ownership is released in `finally`. One read; real errors are never swallowed or retried. |
| `05fe993dbb45013cdcfa4bba8129ce490080421b` | Web: ownership is cleared on account change, `invalidatePendingAuth` (sign-out / `clearAuthState`) and `beginAuthAction`; the listener skip also requires `!changedAccount`. An A-B-A switch still loads A's profile. |
| `6608b433fb7f93f8d4a124d7530452d740484b2e` | Test robustness: Run [`#48125888520`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48125888520) failed `tests/e2e/w4-b2-auth-callback-switch.mjs:536` before any auth step. An instant `isVisible()` probe ran before the lazy `ProductTourView` rendered. It now races both entry CTAs, like `tests/e2e/supabase.mjs`. No assertion changed. |

The `/callback` race is documented as **integration hardening**. It is separate from `FIX-P1-54` and does not change the 121-finding ledger. The backend `>=400` gate in `tests/e2e/supabase.mjs` is unchanged.

### 7.3 Regression tests

- **Flutter** `w6_b2_async_try_error_handling_test.dart` (`10/10`): server RPC `500` → `PostgrestException` with exactly one RPC call and no local success; async `ArgumentError` rethrown with no RPC; signed-out learner → auth error; demo no-payload fallback used once; deterministic fallback error routed through `catch` and surfaced (`explainCalls == 2`, `lessonCalls == 2`); demo transport failure → fallback once; demo HTTP `500` and remote `503` keep localized mapping with `0` fallback calls. Without the fix, the fallback-error tests fail (`Expected: <2>, Actual: <1>`).
- **Web** `src/__tests__/W6B2AuthCallbackProfileRace.test.tsx` (`6/6`): `INITIAL_SESSION` + `SIGNED_IN` + `TOKEN_REFRESHED` mid-read → `authenticated` with one profile read; mount-time `initAuth` race → one read; account switch → `failed`, reads `[callback, other]`, no callback profile attached; real read error → not retried, message contains `Profilni serverdan o‘qib bo‘lmadi`; A-B-A → reads `[A, B, A]`, final profile A; ownership released afterwards. The race cases fail on `ed703c6` (`{ status: 'error', reason: 'failed' }`, the exact CI symptom) and on `1d8e294`.

### 7.4 Local verification (Windows host, Flutter `3.47.9` stable, revision `c197ca5199`, Dart `3.13.7`)

| Check | Result |
|---|---|
| `flutter pub get --enforce-lockfile` | `PASS` |
| `flutter analyze --fatal-infos` | `PASS` (`No issues found!`) |
| `flutter test --coverage` | `PASS` (`751` passed, `2` skipped) |
| `node scripts/check-lcov-floor.mjs mobile/coverage/lcov.info 87` | `PASS` (`87.98%`, `18735/21295` lines, `119` files) |
| `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` | `PASS` (`0` warnings, `0` errors) |
| Auth / callback Vitest (`W6B2AuthCallbackProfileRace`, `w4_b2_web_auth_state_placement`, `W0B3AuthSessionAndRecoveryIsolation`) | `PASS` (`26/26`) |
| W6-B2 contract `W6B2StoreReadinessContract.test.ts` | `PASS` |
| Full `npm run test:coverage` on Windows | `2` timing-only failures under parallel load (`w6_b1_ci_and_test_integrity` `15000ms` timeout; `EnglishTier5ComponentHarness`), different per run; both pass in isolation (`74/74`). The Linux CI `web` job is green. |
| `node tests/e2e/w4-b2-auth-callback-switch.mjs` | `PASS` (Scenario A; Scenario B & C) |
| PostgreSQL `17.11` migration `#44` regression (`cloud_default` + `legacy_grants`) | `PASS` — `44/44` migrations × 2, `#44` 2× idempotency (`7:9` preserved), `25/25` SQL suites × 2 = **`50/50`** |
| `actionlint 1.7.12` on `.github/workflows/ci.yml` | `PASS` (`EXIT=0`) |

### 7.5 Live GitHub Actions — final Run [`#48130935720`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720) on `6608b43` (`success`)

| Job | Result | Duration | URL |
|---|---|---|---|
| `workflow-lint` | `success` | 0.1 min | [job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720/job/147706614783) |
| `web` | `success` | 12.6 min | [job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720/job/147706615302) |
| `edge-functions` | `success` | 0.2 min | [job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720/job/147706615387) |
| `supabase-journey` | `success` (`10/10` journeys `PASS`, no unexpected backend `>=400`; Flutter local Supabase `3` passed, `1` skipped) | 4.0 min | [job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720/job/147706615228) |
| `mobile-test` | `success` | 5.5 min | [job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720/job/147706615552) |
| `mobile-ios-build` | `success` | 6.6 min | [job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720/job/147710568428) |
| `mobile-release` | `success` — credential gate only: `BLOCKED — RELEASE SIGNING CREDENTIALS MISSING`; no APK/AAB built | 0.1 min | [job](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48130935720/job/147710568507) |

**Real macOS iOS build** (`macos-latest` → image `macos-26-arm64/20261130.0538`): `plutil -lint` `ios/Runner/Info.plist: OK`, `ios/Runner/PrivacyInfo.xcprivacy: OK`; `flutter pub get --enforce-lockfile` passed; `flutter build ios --release --no-codesign` → `Xcode build done. 151.1s`, `✓ Built build/ios/iphoneos/Runner.app (33.2MB)`; `build/ios/iphoneos/Runner.app/PrivacyInfo.xcprivacy: OK`; the `CFBundleIdentifier=uz.bilimyol.mobile` and `ITSAppUsesNonExemptEncryption=false` checks passed. The build is unsigned; it is not an App Store or TestFlight artifact.

Intermediate runs, for the record:
- Run [`#48122551725`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48122551725) on `1d8e294`: `mobile-test`, `supabase-journey`, `web`, `edge-functions`, `workflow-lint` and `mobile-release` (gate only) `success`; `mobile-ios-build` was queued and then cancelled by the next push (`cancel-in-progress`).
- Run [`#48125888520`](https://github.com/PirimovUktam/bilimyol-smart-edu/actions/runs/48125888520) on `05fe993`: `web` `failure` (the E2E entry race fixed in `6608b43`); `mobile-ios-build` `cancelled` after 15 min with annotation `The job was not acquired by Runner of type hosted even after multiple attempts` (GitHub macOS arm64 capacity, no steps executed). All other jobs passed.

### 7.6 Independent review (Round 3)

| Track | Subagent | `1d8e294` | Final delta (`37d8ce2`, `05fe993`, `6608b43`) |
|---|---|---|---|
| Architecture (`code-reviewer`) | `abf91ed5-0739-4147-9f78-963086da603f` | `APPROVE` (`0` Crit, `0` Maj, `4` Min) | `APPROVE` (`0` Crit, `0` Maj) |
| Security & Data Integrity (`spec-reviewer`) | `af0fcb53-9fee-4d70-b8be-af03ee56ce9c` | `APPROVE` (`0` Crit, `0` Maj, `3` Min) | `APPROVE`; its stale-owner Minor was fixed in `05fe993` |
| Adversarial QA (`final-reviewer`) | `0cb570f5-6ef7-4df7-a2e5-77928b019c5b` | `REQUEST_CHANGES` (`2` Maj: staggered 3-way supersession could exhaust the re-reads; superseded real errors swallowed and retried) | `APPROVE`; both Majors `ADDRESSED`; `6608b43` adds no assertion weakening |

No Critical or Major finding remains open.

### 7.7 Remaining risks

- **`FIX-P0-26` stays `BLOCKED`.** Android production keystore and Apple Developer signing credentials are not configured. No placeholder or fake secrets were added.
- **Accepted Minor:** in demo mode only, if the deterministic fallback itself throws, the `catch` calls it a second time and the raw error surfaces. The fallback is local, pure and synchronous. Tests pin this behaviour.
- **Not owner-aware:** `refreshProfile` is used only by `lessonSubmissionRunner.ts:402`, never during `/callback`. If it were called mid-callback, the result would fail closed, as before.
- **CI infrastructure:** `macos-latest` arm64 capacity can delay or cancel `mobile-ios-build` before any step runs (seen in `#48125888520`). The ubuntu26 apt mirror slowness seen in `#48094345106` did not recur.
- **Local Windows only:** the full Vitest suite shows load-dependent timeouts under parallel execution. These are not reproduced on Linux CI.
- **Staging / production:** `UNVERIFIED`. Baseline score `49.28 / 100` (`NO-GO`) is preserved.
