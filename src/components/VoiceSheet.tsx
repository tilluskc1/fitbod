import { useEffect, useRef, useState } from 'react';
import type { Profile } from '../types';
import { cardioNotice, composeTalk, gearLabel, talkParse, tapsAfterEdit } from '../lib/todayTalk';
import type { TalkState, Taps } from '../lib/todayTalk';
import type { Question } from '../lib/planToday';
import { armRecognition } from '../lib/speech';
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

/** (#426) No new result for this long auto-stops listening, same as the approved mockup. */
const SILENCE_MS = 2000;
/**
 * (iOS Home Screen voice fix) No event at all — not even a single `onresult`, `onerror` or `onend`
 * — within this long means the recognizer itself never came alive, the known WebKit restriction on
 * speech recognition in iOS Home Screen apps (bugs.webkit.org #225298). `SILENCE_MS` already covers
 * a live recognizer hearing nothing; this is the backstop for a dead one, so the sheet never sits on
 * "Listening…" forever.
 */
const STALL_MS = 5000;

/**
 * The mic's own sheet: listens, shows the transcript, then one of three outcomes — the existing
 * pain stop, the existing per-question fix screens (four "slots"), or a plain "didn't catch that"
 * back to the chips. It parses nothing itself; every reading goes through `talkParse`/`composeTalk`,
 * the same engine typed text already uses, so voice can never disagree with typing.
 */
export default function VoiceSheet({ base, profile, taps, text, recognition, onConfirm, onEditSlot, onPain, onFallback, onBlocked, onClose, askTitle }: Props) {
  const [stage, setStage] = useState<Stage>('listening');
  const [live, setLive] = useState('');
  const [finalText, setFinalText] = useState('');
  const [retryMessage, setRetryMessage] = useState("Didn't catch that.");
  const [attempt, setAttempt] = useState(0);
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

    const resetSilence = () => {
      if (silenceRef.current) clearTimeout(silenceRef.current);
      silenceRef.current = setTimeout(() => recognition.stop(), SILENCE_MS);
    };
    recognition.onresult = (event) => {
      if (stallRef.current) clearTimeout(stallRef.current);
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
    resetSilence();
    stallRef.current = setTimeout(() => {
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.abort();
      onBlocked('stalled');
    }, STALL_MS);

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
    setStage('listening');
    setAttempt((count) => count + 1);
  };

  if (stage === 'listening') {
    return (
      <Sheet title={askTitle ?? 'Listening…'} status={askTitle ? 'Listening…' : undefined} onClose={onClose} variant="voice">
        <div className="tt-voice-listen">
          <div className="tt-voice-mic tt-voice-mic--live" aria-hidden="true">
            <Icon name="mic" size={28} />
            <span className="tt-voice-eq"><i /><i /><i /></span>
          </div>
          <p className="tt-voice-transcript" aria-live="polite">
            {live || 'Say how long, what’s sore, and what to train.'}
          </p>
          <button type="button" className="tt-voice-stop" onClick={() => recognitionRef.current?.stop()}>
            <span className="tt-stopsq" aria-hidden="true" />
            Stop
          </button>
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
      {cardio && <p className="tt-hint">{cardio.charAt(0).toUpperCase() + cardio.slice(1)} noted — not tracked.</p>}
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
