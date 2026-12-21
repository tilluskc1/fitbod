import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../types';
import { cardioNotice, composeTalk, gearLabel, talkParse, tapsAfterEdit } from '../lib/todayTalk';
import type { TalkState, Taps } from '../lib/todayTalk';
import type { Question } from '../lib/planToday';
import { armRecognition, hasStarted } from '../lib/speech';
import type { SpeechRecognitionLike } from '../lib/speech';
import Sheet from './ui/Sheet';
import Icon from './ui/Icon';

type Stage = 'listening' | 'heard' | 'empty' | 'retry';
/** Why the mic is being hidden for the rest of the session (`onBlocked`'s reason). */
export type BlockedReason = 'denied' | 'unsupported' | 'error' | 'stalled';

interface Props {
  base: TalkState;
  profile: Pick<Profile, 'equipment'>;
  /** The chips/text left from any earlier session, so the card matches what `onConfirm` will build. */
  taps: Taps;
  text: string;
  /**
   * Already constructed, configured and started by the caller's own click handler — the mic
   * button has no closer gesture to start from. Omitted when the opener (the centre Ask, #430)
   * has no local click to start from either; this sheet then arms its own on mount.
   */
  recognition?: SpeechRecognitionLike;
  /** (ship-fix, P0-1) A transcript the coach answers (a question, or a swap): true when it was handled, so no plan is read from it. */
  onAnswer?: (transcript: string) => boolean;
  /** "Yes": build from this transcript, unedited. */
  onConfirm: (transcript: string) => void;
  /** Tapped one of the four slots: open that question, seeded with this transcript. */
  onEditSlot: (question: Question, transcript: string) => void;
  /** Pain was heard: hand straight to the existing pain stop, never a heard-you card for it. */
  onPain: (transcript: string) => void;
  /** Nothing usable was heard, or the lifter asked for chips instead. */
  onFallback: () => void;
  /** A start error, unsupported API, or a permission denial: hide the mic for the rest of the session. */
  onBlocked: (reason: BlockedReason) => void;
  onClose: () => void;
  /** (#430) Opened from the centre Ask: the listening sheet asks "What do you want to do today?". */
  askTitle?: string;
}

/** (#426) After the first words, this long with no new result auto-stops listening. */
const SILENCE_MS = 2000;
/**
 * (#506) Once the recognizer reports it is listening, the lifter gets this long to start talking.
 * The old 2 s window started when the sheet opened, so it ran out behind the iPhone permission
 * prompt (and again before most people started talking), which is why voice took 2–3 taps.
 */
const FIRST_SPEECH_MS = 8000;
/**
 * No event at all (`onstart`, `onaudiostart`, `onresult`, `onerror`, `onend`) within this long means
 * the recognizer never came alive. Long enough to cover a first-time permission prompt. (#506) It
 * now offers Try again instead of hiding the mic for the session.
 */
const STALL_MS = 12000;

/**
 * The mic's own sheet: listens, shows the transcript, then one of three outcomes — the existing
 * pain stop, the existing per-question fix screens (four "slots"), or a plain "didn't catch that"
 * back to the chips. It parses nothing itself; every reading goes through `talkParse`/`composeTalk`,
 * the same engine typed text already uses, so voice can never disagree with typing.
 */
export default function VoiceSheet({ base, profile, taps, text, recognition, onAnswer, onConfirm, onEditSlot, onPain, onFallback, onBlocked, onClose, askTitle }: Props) {
  const [stage, setStage] = useState<Stage>('listening');
  const [live, setLive] = useState('');
  const [finalText, setFinalText] = useState('');
  const [retryMessage, setRetryMessage] = useState("Didn't catch that.");
  const [attempt, setAttempt] = useState(0);
  // (#506) False until the recognizer says it is listening, so a permission prompt never reads as "Listening…".
  const [listening, setListening] = useState(false);
  const liveRef = useRef('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // The caller's already-started recognizer, for this mount only; a retry always arms its own.
  const armedRef = useRef<SpeechRecognitionLike | undefined>(recognition);
  const silenceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stallRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // onerror's retry message must survive the onend that follows it in real browsers (the fake
  // recognizer used by the e2e check fires only one or the other, so it can't catch this).
  const erroredRef = useRef(false);

  useEffect(() => {
    erroredRef.current = false;
    let active: SpeechRecognitionLike | null;
    try {
      active = armedRef.current ?? armRecognition();
    } catch {
      onBlocked('error');
      return undefined;
    }
    armedRef.current = undefined;
    if (!active) {
      onBlocked('unsupported');
      return undefined;
    }
    const recognition = active; // local alias, shadowing the prop on purpose: the prop is spent after mount.
    recognitionRef.current = recognition;

    const waitFor = (ms: number) => {
      if (silenceRef.current) clearTimeout(silenceRef.current);
      silenceRef.current = setTimeout(() => recognition.stop(), ms);
    };
    const resetSilence = () => waitFor(SILENCE_MS);
    // (#506) The pre-speech window starts only once the recognizer is actually listening, never
    // while a permission prompt is still up.
    const onListening = () => {
      if (stallRef.current) clearTimeout(stallRef.current);
      stallRef.current = undefined;
      if (liveRef.current) return; // already hearing words: the 2 s silence window is in charge
      setListening(true);
      waitFor(FIRST_SPEECH_MS);
    };
    recognition.onstart = onListening;
    recognition.onaudiostart = onListening;
    recognition.onresult = (event) => {
      if (stallRef.current) clearTimeout(stallRef.current);
      setListening(true);
      let text = '';
      for (let i = 0; i < event.results.length; i += 1) text += event.results[i][0].transcript;
      liveRef.current = text;
      setLive(text);
      resetSilence();
    };
    recognition.onerror = (event) => {
      if (silenceRef.current) clearTimeout(silenceRef.current);
      if (stallRef.current) clearTimeout(stallRef.current);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        onBlocked('denied');
        return;
      }
      // Our own stop()/abort() surfaces as this error in some browsers; onend settles it instead.
      if (event.error === 'aborted') return;
      erroredRef.current = true;
      setRetryMessage(event.error === 'network'
        ? "Voice needs your browser's speech service online."
        : "Say how long, what's sore, and what to train.");
      setStage('retry');
    };
    recognition.onend = () => {
      if (silenceRef.current) clearTimeout(silenceRef.current);
      if (stallRef.current) clearTimeout(stallRef.current);
      if (erroredRef.current) return; // onerror already chose the stage and message for this attempt.
      const text = liveRef.current.trim();
      if (!text) {
        setStage('empty');
        return;
      }
      setFinalText(text);
      if (onAnswer?.(text)) return;
      const parsed = talkParse(text);
      if (parsed.pain) {
        onPain(text);
        return;
      }
      if (Object.keys(parsed).length === 0) {
        setStage('empty');
        return;
      }
      setStage('heard');
    };
    // (#506) A recognizer that reported "listening" before this effect ran gets its window now.
    if (hasStarted(recognition)) onListening();
    else {
      stallRef.current = setTimeout(() => {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.onstart = null;
        recognition.onaudiostart = null;
        recognition.abort();
        // (#506) Keep the mic: a slow start is not a broken mic. Try again re-arms in a real tap.
        setRetryMessage("Voice didn't start. Try again, or type it instead.");
        setStage('retry');
      }, STALL_MS);
    }

    // (#440) The tab losing focus mid-listen (a call, another app, the lock screen) stops the mic
    // cleanly through the same `onend` path a silence timeout already takes, instead of leaving
    // the sheet stuck on "Listening…" with a recognizer no one can hear.
    const onVisibilityChange = () => { if (document.hidden) recognition.stop(); };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (silenceRef.current) clearTimeout(silenceRef.current);
      if (stallRef.current) clearTimeout(stallRef.current);
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.onstart = null;
      recognition.onaudiostart = null;
      recognition.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const retry = () => {
    // (#440) Armed right here, inside the real tap on "Try again" — same reason the mic button
    // arms before this sheet ever mounts: WebKit needs `start()` inside the gesture itself.
    let fresh: SpeechRecognitionLike | null;
    try {
      fresh = armRecognition();
    } catch {
      onBlocked('error');
      return;
    }
    if (!fresh) {
      onBlocked('unsupported');
      return;
    }
    armedRef.current = fresh;
    liveRef.current = '';
    setLive('');
    setListening(false);
    setStage('listening');
    setAttempt((count) => count + 1);
  };

  if (stage === 'listening') {
    return (
      <Sheet title={askTitle ?? 'What do you want to do today?'} status={askTitle ? 'Listening…' : undefined} onClose={onClose} variant="voice">
        <div className="tt-voice-listen">
          <div className="tt-voice-mic tt-voice-mic--live" aria-hidden="true">
            <Icon name="mic" size={28} />
            <span className="tt-voice-eq"><i /><i /><i /></span>
          </div>
          <p className="tt-voice-transcript" aria-live="polite">
            {live || (listening ? 'Say how long, what’s sore, and what to train. Or ask about your last lift.' : 'Turning on the microphone. Allow it if your browser asks.')}
          </p>
          <button type="button" className="tt-voice-stop" onClick={() => recognitionRef.current?.stop()}>
            <span className="tt-stopsq" aria-hidden="true" />
            Stop
          </button>
          <p className="tt-hint">Your browser turns speech into text and may send it to its provider.</p>
        </div>
      </Sheet>
    );
  }

  if (stage === 'empty' || stage === 'retry') {
    return (
      <Sheet title="Didn't catch that" onClose={onClose} variant="voice">
        <p className="tt-warn tt-voice-notheard">{stage === 'retry' ? retryMessage : "Say how long, what's sore, and what to train."}</p>
        <div className="tt-bar">
          <button type="button" className="pill-primary" onClick={retry}>Try again</button>
          <button type="button" className="secondary" onClick={onFallback}>Use the chips instead</button>
        </div>
      </Sheet>
    );
  }

  // Same inputs `onConfirm` builds from (see TodayTalk's voiceConfirm), so the card never shows
  // something different from the plan a tap on "Yes, build it" produces.
  const talk = composeTalk(base, finalText, tapsAfterEdit(taps, text, finalText));
  const cardio = cardioNotice(finalText);
  const slots: { question: Question; label: string; value: string }[] = [
    { question: 'time', label: 'Time', value: `${talk.minutes} min` },
    { question: 'sore', label: 'Sore', value: talk.sore.length ? talk.sore.join(', ') : 'Nothing' },
    { question: 'train', label: 'Train', value: talk.train.length ? talk.train.join(', ') : 'Not set' },
    { question: 'gear', label: 'Gear', value: gearLabel(talk.equipment, profile) },
  ];

  return (
    <Sheet title="Here's what I heard" onClose={onClose} variant="voice">
      <p className="tt-voice-transcript tt-voice-transcript--done">“{finalText}”</p>
      {cardio && <p className="tt-hint">{cardio.charAt(0).toUpperCase() + cardio.slice(1)} noted, not tracked.</p>}
      <div className="tt-voice-slots">
        {slots.map((slot) => (
          <button key={slot.question} type="button" className="tt-voice-slot" onClick={() => onEditSlot(slot.question, finalText)}>
            <span className="tt-voice-slot__label">{slot.label}</span>
            <span className="tt-voice-slot__value">{slot.value}</span>
            <Icon name="edit" size={16} label={`Fix ${slot.label.toLowerCase()}`} />
          </button>
        ))}
      </div>
      <div className="tt-bar">
        <button type="button" className="pill-primary" onClick={() => onConfirm(finalText)}>Yes, build it</button>
        <button type="button" className="secondary" onClick={onFallback}>No, use chips</button>
      </div>
    </Sheet>
  );
}
