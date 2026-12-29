# BilimYo‘l Turkish — Speaking Practice & Voice Privacy Specification

## 1. Platform Capability Matrix

| Platform / Browser | Speech-to-Text (`tr-TR`) | On-Device Mode (`processLocally`) | Remote Cloud Processing | Consent Gate Before `start()` | Pronunciation Scoring |
|---|---|---|---|---|---|
| **Chrome / Chromium 139+** (with `tr-TR` pack installed) | Supported | **Yes (`available`)** — forced via `rec.processLocally = true` | No — audio stays on device | Not needed (audio never leaves device) | **No** — transcript keyword overlap only |
| **Chrome / Chromium 139+** (`tr-TR` pack `downloadable`) | Supported | **Installable** via `SpeechRecognition.install({ langs: ['tr-TR'], processLocally: true })` | Only if user declines install & explicitly consents to session cloud STT | **Required** for cloud fallback; explicit user tap for local download | **No** — transcript keyword overlap only |
| **Older Chrome / Edge / Safari** | Supported (`webkitSpeechRecognition` / `SpeechRecognition`) | Not exposed (`unknown` / `unavailable`) | Browser vendor cloud (Google / Microsoft / Apple) | **Mandatory** inline consent before first `start()` (`sessionStorage` only) | **No** — transcript keyword overlap only |
| **Firefox / Unsupported WebView** | Not available | No | No | N/A (mic button not rendered) | **No** — shadowing audio + typed text practice |
| **Flutter Mobile (Android / iOS)** | **Supported** (`speech_to_text` plugin via `mobile/lib/core/speech/turkish_speech_engine.dart`, resolving `tr_TR`) | **Preferred (`onDevice: true`)** via `SpeechListenOptions(onDevice: true)` on Android & iOS | Only if on-device STT is unavailable and the user explicitly grants session-only cloud STT consent | **Mandatory** in-memory session consent dialog (`_requestCloudSpeechConsent`) before any cloud fallback; graceful fallback to 1.0×/0.75× neural shadowing + typed text when unsupported | **No** — transcript keyword overlap only |

## 2. Data Flow & Storage Policy

1. **Zero Server Audio Storage:** BilimYo‘l never invokes `MediaRecorder`, never records microphone streams via `getUserMedia`, and never uploads or persists learner voice audio to Supabase, Vercel, or third-party endpoints on either Web or Flutter mobile.
2. **On-Device Priority:**
   - **Web:** On supporting Chromium builds, BilimYo‘l probes `SpeechRecognition.available({ langs: ['tr-TR'], processLocally: true })`. When `available`, `recognition.processLocally = true` is strictly enforced so audio never leaves the device.
   - **Flutter Mobile:** `SpeechToTextTurkishEngine` (`mobile/lib/core/speech/turkish_speech_engine.dart`, powered by `speech_to_text`) requests on-device OS speech recognition via `SpeechListenOptions(onDevice: true)` on Android and iOS.
3. **Explicit Session-Only Consent for Vendor Cloud STT:** When on-device recognition is unavailable or unknown, both Web (`sessionStorage` key `bilimyol_tr_remote_speech_consent`, cleared when the tab closes) and Flutter mobile (in-memory `_cloudConsentGranted` dialog inside `TurkishSpeakingStudioWidget`) display an explicit disclosure before starting recognition and block cloud STT unless the learner consents for that session only.
4. **Honest Evaluation Labelling:** Both Web and Flutter explicitly label feedback as **keyword matching on recognized/typed text** — never as acoustic pronunciation assessment — and never penalize regional accents.
