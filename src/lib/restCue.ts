export interface RestTick {
  /** Seconds left on the previous tick. */
  prev: number;
  remaining: number;
  /** A rest clock exists (false once the rest was cleared or the session ended). */
  active: boolean;
  paused: boolean;
  muted: boolean;
}

/** True on the one tick where a running rest reaches zero. */
export function restEnded({ prev, remaining, active, paused }: RestTick): boolean {
  return active && !paused && prev > 0 && remaining === 0;
}

/** The tone and vibration fire only for that tick, and never when muted. */
export function shouldCue(tick: RestTick): boolean {
  return !tick.muted && restEnded(tick);
}

// Mute lasts for the open workout (its session id): in memory only, never stored.
let mutedSession: string | null = null;
export const isRestMuted = (sessionId: string) => mutedSession === sessionId;
export const setRestMuted = (sessionId: string, value: boolean) => {
  mutedSession = value ? sessionId : null;
};

/**
 * (#510) How this device signals the end of rest, chosen in Training settings. Device-local, like
 * `hiddenResume`: never part of the workout record, the backup or a sync. Absent means "sound".
 */
export type RestCueMode = 'sound' | 'vibrate' | 'off';
export const REST_CUE_KEY = 'fitbod-clone-v1:rest-cue';

type KeyStore = Pick<Storage, 'getItem' | 'setItem'>;
function store(): KeyStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readRestCueMode(from: KeyStore | null = store()): RestCueMode {
  try {
    const value = from?.getItem(REST_CUE_KEY);
    return value === 'vibrate' || value === 'off' ? value : 'sound';
  } catch {
    return 'sound';
  }
}

export function writeRestCueMode(mode: RestCueMode, to: KeyStore | null = store()): void {
  try {
    to?.setItem(REST_CUE_KEY, mode);
  } catch {
    // Storage refused: the choice lasts for this visit only.
  }
}

/** Vibration exists on this device (never on iPhone), so "Vibrate only" is worth offering. */
export function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** The two notes and their level (#510): loud enough for a gym, short enough not to annoy. */
export const CUE_TONES = [880, 1175] as const;
export const CUE_NOTE_S = 0.25;
export const CUE_GAIN = 0.6;
/** The chime plays once more after this long unless the lifter taps first. */
export const CUE_REPEAT_MS = 1000;

let audio: AudioContext | null = null;
let repeatTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Call from a user gesture so the browser lets the end-of-rest tone play. (#510, D4) Where the
 * Audio Session API exists (Safari 17+), `transient` lets a short cue play with the silent switch on
 * while the lifter's music keeps going; `playback` would pause their music, so it is never used.
 */
export function primeRestAudio(): void {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'transient') session.type = 'transient';
  } catch {
    // Older browsers: the default session applies (the silent switch mutes the tone).
  }
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    // Web Audio unavailable: the cue degrades to vibration (where it exists) and the visible flash.
  }
}

function chime(context: AudioContext): void {
  const gain = context.createGain();
  gain.connect(context.destination);
  CUE_TONES.forEach((frequency, i) => {
    const start = context.currentTime + i * CUE_NOTE_S;
    const osc = context.createOscillator();
    const note = context.createGain();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    note.gain.setValueAtTime(0.0001, start);
    note.gain.exponentialRampToValueAtTime(CUE_GAIN, start + 0.02);
    note.gain.exponentialRampToValueAtTime(0.0001, start + CUE_NOTE_S);
    osc.connect(note).connect(gain);
    osc.start(start);
    osc.stop(start + CUE_NOTE_S);
  });
}

/** Stops the pending repeat: any tap in the logger after rest ends means the lifter noticed. */
export function cancelRestCue(): void {
  if (repeatTimer) clearTimeout(repeatTimer);
  repeatTimer = undefined;
}

/** (#510 review) Settings' test chime: one chime, no repeat, and it never touches a live rest's repeat. */
export function previewRestCue(): void {
  primeRestAudio();
  if (!audio) return;
  try {
    void audio.resume();
    chime(audio);
  } catch {
    // Best effort.
  }
}

export function playRestCue(mode: RestCueMode = readRestCueMode()): void {
  cancelRestCue();
  if (mode === 'off') return;
  try {
    navigator.vibrate?.([200, 100, 200]);
  } catch {
    // Vibration blocked or unsupported.
  }
  if (mode !== 'sound' || !audio) return;
  const context = audio;
  try {
    void context.resume();
    chime(context);
    repeatTimer = setTimeout(() => {
      repeatTimer = undefined;
      try { chime(context); } catch { /* best effort */ }
    }, CUE_REPEAT_MS);
  } catch {
    // Tone is best effort; the visible flash still shows.
  }
}
