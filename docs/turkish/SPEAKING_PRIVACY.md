# BilimYo‘l Turkish — Speaking Practice & Voice Privacy Specification

## 1. Platform Capability Matrix

| Platform / Browser | Speech-to-Text (`tr-TR`) | On-Device Mode (`processLocally`) | Remote Cloud Processing | Consent Gate Before `start()` | Pronunciation Scoring |
|---|---|---|---|---|---|
| **Chrome / Chromium 139+** (with `tr-TR` pack installed) | Supported | **Yes (`available`)** — forced via `rec.processLocally = true` | No — audio stays on device | Not needed (audio never leaves device) | **No** — transcript keyword overlap only |
| **Chrome / Chromium 139+** (`tr-TR` pack `downloadable`) | Supported | **Installable** via `SpeechRecognition.install({ langs: ['tr-TR'], processLocally: true })` | Only if user declines install & explicitly consents to session cloud STT | **Required** for cloud fallback; explicit user tap for local download | **No** — transcript keyword overlap only |
| **Older Chrome / Edge / Safari** | Supported (`webkitSpeechRecognition` / `SpeechRecognition`) | Not exposed (`unknown` / `unavailable`) | Browser vendor cloud (Google / Microsoft / Apple) | **Mandatory** inline consent before first `start()` (`sessionStorage` only) | **No** — transcript keyword overlap only |
| **Firefox / Unsupported WebView** | Not available | No | No | N/A (mic button not rendered) | **No** — shadowing audio + typed text practice |
| **Flutter Mobile (Android / iOS)** | **Not integrated** (no microphone/STT plugin) | No | No | N/A | **No** — 1.0×/0.75× neural shadowing + typed text keyword comparison |

## 2. Data Flow & Storage Policy

1. **Zero Server Audio Storage:** BilimYo‘l never invokes `MediaRecorder`, never records microphone streams via `getUserMedia`, and never uploads learner voice audio to Supabase, Vercel, or third-party endpoints.
2. **On-Device Priority:** On supporting Chromium builds, BilimYo‘l probes `SpeechRecognition.available({ langs: ['tr-TR'], processLocally: true })`. When `available`, `recognition.processLocally = true` is strictly enforced so audio never leaves the device.
3. **Explicit Session-Only Consent for Vendor Cloud STT:** When on-device recognition is unavailable or unknown, BilimYo‘l displays an inline disclosure explaining that the browser vendor (Google/Microsoft/Apple) processes audio to produce text, while BilimYo‘l receives only the recognized text locally in the browser and stores no audio. Calling `recognition.start()` is blocked unless the user clicks **"Roziman (faqat shu seans)"** (stored only in `sessionStorage` under `bilimyol_tr_remote_speech_consent`, cleared automatically when the tab closes).
4. **Honest Evaluation Labelling:** Both Web and Flutter explicitly label feedback as **keyword matching on recognized/typed text** — never as acoustic pronunciation assessment — and never penalize regional accents.
