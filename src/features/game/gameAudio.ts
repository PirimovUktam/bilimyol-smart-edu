import { RUNNER_SECTOR_MS, type RunnerEvent, type RunnerEventSource, type RunnerState } from "./gameEngine";

export type RunnerSound =
  | "start"
  | "move"
  | "jump"
  | "land"
  | "star"
  | "planet"
  | "asteroidHit"
  | "barrierHit"
  | "dodge"
  | "discovery"
  | "sector"
  | "pause"
  | "resume"
  | "complete"
  | "over"
  | "newRecord"
  | "soundOn";

const SOUND_KEY = "bilimyol.cosmic-runner.sound.v1";
type AudioContextConstructor = new () => AudioContext;
type WindowWithWebkitAudio = Window & {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
};

let audioContext: AudioContext | null = null;
let enabled = true;
let loaded = false;
let lastMoveAt = -Infinity;
const activeSources = new Set<AudioScheduledSourceNode>();

export function getRunnerEventSounds(event: RunnerEvent, source: RunnerEventSource): RunnerSound[] {
  if (event === null) return [];
  if (event === "discovery") {
    const sourceSound = source === "star"
      ? "star"
      : source === "planet"
        ? "planet"
        : source === "dodge"
          ? "dodge"
          : null;
    return sourceSound ? [sourceSound, "discovery"] : ["discovery"];
  }
  if (event === "star") return ["star"];
  if (event === "planet") return ["planet"];
  if (event === "hit") return ["asteroidHit"];
  if (event === "barrier") return ["barrierHit"];
  if (event === "dodge") return ["dodge"];
  if (event === "sector") return ["sector"];
  return [];
}

export function getRunnerFrameSounds(previous: RunnerState, next: RunnerState): RunnerSound[] {
  const sounds: RunnerSound[] = [];
  const previousSector = Math.floor(previous.elapsedMs / RUNNER_SECTOR_MS);
  const nextSector = Math.floor(next.elapsedMs / RUNNER_SECTOR_MS);
  if (nextSector > previousSector && next.status === "running") sounds.push("sector");
  if (next.eventSequence !== previous.eventSequence && next.event !== "sector") {
    sounds.push(...getRunnerEventSounds(next.event, next.eventSource));
  }
  if (previous.jumpMs > 0 && next.jumpMs === 0 && next.status === "running") sounds.push("land");
  return sounds;
}

export function getRunnerResultSounds(status: "over" | "complete", newRecord: boolean): RunnerSound[] {
  return newRecord ? [status, "newRecord"] : [status];
}

function readSoundPreference(): boolean {
  try {
    return typeof window === "undefined" || window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function isRunnerSoundEnabled(): boolean {
  if (!loaded) {
    enabled = readSoundPreference();
    loaded = true;
  }
  return enabled;
}

export function stopRunnerSounds(): void {
  for (const source of activeSources) {
    try { source.stop(); } catch { /* The source may have already ended. */ }
  }
  activeSources.clear();
  lastMoveAt = -Infinity;
}

export function suspendRunnerAudio(): void {
  stopRunnerSounds();
  if (audioContext && audioContext.state === "running") {
    void audioContext.suspend().catch(() => {});
  }
}

export function setRunnerSoundEnabled(value: boolean): void {
  loaded = true;
  enabled = value;
  try {
    window.localStorage.setItem(SOUND_KEY, value ? "on" : "off");
  } catch {
    // Sound works for this session even if browser storage is unavailable.
  }
  if (value) playRunnerSound("soundOn");
  else stopRunnerSounds();
}

type ToneOptions = {
  frequency: number;
  startAt: number;
  duration: number;
  wave: OscillatorType;
  volume: number;
  endFrequency?: number;
};

function trackSource(source: AudioScheduledSourceNode, cleanup: () => void): void {
  activeSources.add(source);
  source.onended = () => {
    try { source.disconnect(); } catch { /* Already disconnected. */ }
    cleanup();
    activeSources.delete(source);
  };
}

function playTone(context: AudioContext, options: ToneOptions): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const { frequency, startAt, duration, wave, volume, endFrequency } = options;
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(frequency, startAt);
  if (endFrequency !== undefined) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startAt + duration);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + Math.min(0.018, duration * 0.18));
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  trackSource(oscillator, () => { try { gain.disconnect(); } catch { /* Already disconnected. */ } });
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}

function playNoise(context: AudioContext, startAt: number, duration: number, volume: number, highPass = 900): void {
  const sampleRate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.max(1, Math.floor(sampleRate * duration)), sampleRate);
  const channel = buffer.getChannelData(0);
  let seed = 17;
  for (let index = 0; index < channel.length; index += 1) {
    seed = (seed * 16_807) % 2_147_483_647;
    channel[index] = (seed / 2_147_483_647 * 2 - 1) * (1 - index / channel.length);
  }
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  filter.type = "highpass";
  filter.frequency.setValueAtTime(highPass, startAt);
  gain.gain.setValueAtTime(volume, startAt);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  source.buffer = buffer;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  trackSource(source, () => {
    try { filter.disconnect(); gain.disconnect(); } catch { /* Already disconnected. */ }
  });
  source.start(startAt);
  source.stop(startAt + duration + 0.02);
}

function playSequence(context: AudioContext, now: number, notes: number[], wave: OscillatorType, duration: number, volume: number): void {
  const noteDuration = duration / notes.length;
  notes.forEach((frequency, index) => {
    playTone(context, {
      frequency,
      startAt: now + index * noteDuration * 0.78,
      duration: noteDuration,
      wave,
      volume,
    });
  });
}

function playSpecialSound(context: AudioContext, sound: RunnerSound, now: number): void {
  switch (sound) {
    case "move":
      playTone(context, { frequency: 320, endFrequency: 470, startAt: now, duration: 0.055, wave: "sine", volume: 0.035 });
      return;
    case "jump":
      playTone(context, { frequency: 220, endFrequency: 740, startAt: now, duration: 0.22, wave: "triangle", volume: 0.06 });
      playNoise(context, now, 0.18, 0.018, 1_200);
      return;
    case "land":
      playTone(context, { frequency: 150, endFrequency: 95, startAt: now, duration: 0.09, wave: "sine", volume: 0.035 });
      return;
    case "asteroidHit":
      playTone(context, { frequency: 180, endFrequency: 72, startAt: now, duration: 0.25, wave: "sawtooth", volume: 0.12 });
      playNoise(context, now, 0.16, 0.055, 260);
      return;
    case "barrierHit":
      playSequence(context, now, [720, 470, 270], "square", 0.24, 0.055);
      playNoise(context, now, 0.12, 0.028, 1_800);
      return;
    case "dodge":
      playTone(context, { frequency: 260, endFrequency: 980, startAt: now, duration: 0.18, wave: "triangle", volume: 0.06 });
      playSequence(context, now + 0.08, [660, 880], "sine", 0.18, 0.06);
      return;
    case "planet":
      playSequence(context, now, [330, 440, 660], "sine", 0.35, 0.07);
      playTone(context, { frequency: 990, startAt: now + 0.23, duration: 0.15, wave: "sine", volume: 0.035 });
      return;
    case "pause":
      playSequence(context, now, [320, 240], "sine", 0.16, 0.05);
      return;
    case "resume":
      playSequence(context, now, [240, 360], "sine", 0.16, 0.05);
      return;
    case "newRecord":
      playSequence(context, now, [523, 659, 784, 1047, 1318, 1568], "sine", 0.95, 0.12);
      playTone(context, { frequency: 2093, startAt: now + 0.72, duration: 0.32, wave: "sine", volume: 0.05 });
      return;
    case "soundOn":
      playSequence(context, now, [660, 880], "sine", 0.16, 0.06);
      return;
    default:
      return;
  }
}

export function playRunnerSound(sound: RunnerSound, delayMs = 0): void {
  if (!isRunnerSoundEnabled() || typeof window === "undefined") return;
  if (sound === "move") {
    const nowMs = performance.now();
    if (nowMs - lastMoveAt < 65) return;
    lastMoveAt = nowMs;
  }

  const browserWindow = window as WindowWithWebkitAudio;
  const AudioContextConstructor = browserWindow.AudioContext ?? browserWindow.webkitAudioContext;
  if (!AudioContextConstructor) return;

  try {
    const context = audioContext ?? (audioContext = new AudioContextConstructor());
    if (context.state === "suspended") void context.resume().catch(() => {});
    const now = context.currentTime + Math.max(0, delayMs) / 1_000;
    const profiles: Partial<Record<RunnerSound, { notes: number[]; wave: OscillatorType; duration: number; volume: number }>> = {
      start: { notes: [392, 523, 659], wave: "sine", duration: 0.34, volume: 0.12 },
      star: { notes: [880, 1175], wave: "sine", duration: 0.16, volume: 0.08 },
      discovery: { notes: [523, 659, 784, 1047], wave: "sine", duration: 0.48, volume: 0.12 },
      sector: { notes: [392, 494, 587], wave: "sine", duration: 0.3, volume: 0.08 },
      complete: { notes: [523, 659, 784, 1047, 1318], wave: "sine", duration: 0.7, volume: 0.13 },
      over: { notes: [392, 330, 262], wave: "triangle", duration: 0.42, volume: 0.09 },
    };
    const profile = profiles[sound];
    if (profile) playSequence(context, now, profile.notes, profile.wave, profile.duration, profile.volume);
    playSpecialSound(context, sound, now);
  } catch {
    // Missing or unavailable audio hardware must never interrupt gameplay.
  }
}
