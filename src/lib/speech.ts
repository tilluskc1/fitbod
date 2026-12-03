/** The handful of Web Speech API members this file reads or calls. Not the full DOM lib type. */
export interface SpeechResultEvent {
  results: { 0: { transcript: string } }[];
}
export interface SpeechErrorEvent {
  error: string;
}
export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  /** (#506) The recognizer is actually listening (after any permission prompt). Not in every browser. */
  onstart?: (() => void) | null;
  onaudiostart?: (() => void) | null;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function speechRecognitionCtor(): SpeechRecognitionCtor | null {
  // #203 renders this component server-side (react-dom-server) in tests, where there is no window.
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Feature-detect; R1 (#426) says the mic shows only where this is true. (#506) False in the iOS Home
 * Screen app too, where the API exists but never answers: typing comes first there.
 */
export function voiceSupported(): boolean {
  return speechRecognitionCtor() !== null && !iosHomeScreenApp();
}

/** (#506) The API exists but this is the iOS Home Screen app, so voice is held back on purpose. */
export function voiceHeldBack(): boolean {
  return speechRecognitionCtor() !== null && iosHomeScreenApp();
}

/** A fresh recognizer, or null when the browser has none (R1: the mic is hidden instead). */
export function newRecognition(): SpeechRecognitionLike | null {
  const Ctor = speechRecognitionCtor();
  return Ctor ? new Ctor() : null;
}

/**
 * A recognizer, configured and already started. WebKit requires `start()` (it drives
 * `getUserMedia` under the hood) to run synchronously inside the real tap that asked for it, not
 * after a React render has deferred it — call this directly in the click handler, never inside a
 * `useEffect`. Null when the browser has none; throws (uncaught) when `start()` itself rejects, so
 * the caller's own try/catch decides what "blocked" means for its UI.
 */
export function armRecognition(): SpeechRecognitionLike | null {
  const recognition = newRecognition();
  if (!recognition) return null;
  recognition.lang = navigator.language || 'en-US';
  recognition.continuous = false;
  recognition.interimResults = true;
  // (#506) `onstart` can fire before the sheet that owns this recognizer has mounted and wired its
  // own handlers; remember it here so the sheet can tell "already listening" from "still waiting".
  recognition.onstart = () => { started.add(recognition); };
  recognition.onaudiostart = () => { started.add(recognition); };
  recognition.start();
  return recognition;
}

const started = new WeakSet<SpeechRecognitionLike>();

/** (#506) Whether this recognizer has already reported that it is listening. */
export function hasStarted(recognition: SpeechRecognitionLike): boolean {
  return started.has(recognition);
}

/**
 * (#506) The installed iOS Home Screen app. Speech recognition never fires any event there on most
 * iOS versions (bugs.webkit.org #225298), so voice is not offered at all: typing comes first.
 * `navigator.standalone` exists only on Apple's WebKit, so an installed Android app keeps its mic.
 */
export function iosHomeScreenApp(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
