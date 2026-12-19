export type RunnerSound = "start" | "star" | "hit" | "dodge" | "discovery" | "sector" | "complete" | "over";

const SOUND_KEY = "bilimyol.cosmic-runner.sound.v1";
let audioContext: AudioContext | null = null;
let enabled = true;
let loaded = false;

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

export function setRunnerSoundEnabled(value: boolean): void {
  loaded = true;
  enabled = value;
  try {
    window.localStorage.setItem(SOUND_KEY, value ? "on" : "off");
  } catch {
    // Sound works for this session even if browser storage is unavailable.
  }
  if (value) playRunnerSound("star");
}

export function playRunnerSound(sound: RunnerSound): void {
  if (!isRunnerSoundEnabled() || typeof window === "undefined") return;
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) return;

  try {
    audioContext ??= new AudioContextConstructor();
    if (audioContext.state === "suspended") void audioContext.resume();
    const context = audioContext;
    const now = context.currentTime;
    const profiles: Record<RunnerSound, { notes: number[]; wave: OscillatorType; duration: number; volume: number }> = {
      start: { notes: [392, 523, 659], wave: "sine", duration: 0.34, volume: 0.12 },
      star: { notes: [880, 1175], wave: "sine", duration: 0.16, volume: 0.08 },
      hit: { notes: [190, 125], wave: "triangle", duration: 0.25, volume: 0.11 },
      dodge: { notes: [440, 660, 880], wave: "triangle", duration: 0.22, volume: 0.09 },
      discovery: { notes: [523, 659, 784, 1047], wave: "sine", duration: 0.48, volume: 0.12 },
      sector: { notes: [392, 494, 587], wave: "sine", duration: 0.3, volume: 0.08 },
      complete: { notes: [523, 659, 784, 1047, 1318], wave: "sine", duration: 0.7, volume: 0.13 },
      over: { notes: [392, 330, 262], wave: "triangle", duration: 0.42, volume: 0.09 },
    };
    const profile = profiles[sound];
    const noteDuration = profile.duration / profile.notes.length;
    profile.notes.forEach((frequency, index) => {
      const startAt = now + index * noteDuration * 0.78;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = profile.wave;
      oscillator.frequency.setValueAtTime(frequency, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(profile.volume, startAt + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + noteDuration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(startAt);
      oscillator.stop(startAt + noteDuration + 0.015);
    });
  } catch {
    // Missing or unavailable audio hardware must never interrupt gameplay.
  }
}
