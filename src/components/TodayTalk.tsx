import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MuscleGroup, Profile } from '../types';
import type { EquipmentChoice } from '../lib/adapt';
import { AREAS } from '../lib/areas';
import type { Area } from '../lib/areas';
import { noticeText } from '../lib/constraints';
import { PAIN_CHECK } from '../lib/safety';
import { restLabel } from '../lib/sessionTime';
import { NO_TAPS, composeTalk, gearLabel, tapsAfterEdit } from '../lib/todayTalk';
import type { CustomDayPreview, TalkState, Taps } from '../lib/todayTalk';
import {
  NO_PAIN_ANSWER, QUESTIONS, answerPain, gearChoices, isPlannedPick, nothingSore, painStops, pickPlanned, planLine, timeChoices,
  toggleSore, toggleTrain,
} from '../lib/planToday';
import type { Question } from '../lib/planToday';
import Icon from './ui/Icon';
import VoiceSheet from './VoiceSheet';
import type { BlockedReason } from './VoiceSheet';
import { armRecognition, voiceHeldBack, voiceSupported } from '../lib/speech';
import type { SpeechRecognitionLike } from '../lib/speech';
import { currentDevice } from '../lib/install';
import { ASK_TITLE } from './OpenWorkout';
import BodyMap from './BodyMap';
import { talkMapMuscles } from '../lib/bodyMap';
import type { Shade } from '../lib/bodyMap';
import { track } from '../lib/events';
import type { CoachReply } from '../lib/coachAnswer';
import type { NutritionParseResult } from '../lib/nutritionParse';
import NutritionLogPill, { type NutritionLogActions } from './NutritionLogPill';

/** (Nutrition P3) A coach answer, or a food log read from the same message (only when Nutrition is on). */
export type TalkReply = CoachReply | { kind: 'nutrition-log'; result: NutritionParseResult };

interface Props {
  profile: Profile;
  /** The planned day's name, for the badge and Q3's "My planned day". */
  plannedName: string;
  /**
   * (#296 r2) While a today-only override stands: the day being trained, the same name the hero
   * shows (App passes the one `program.name`). (design P1) Unused since the closed card lost its badge.
   */
  todayName?: string;
  /** The planned day's areas: what "My planned day" trains. */
  plannedAreas: Area[];
  /** (#302 review 1) The planned day's own muscles: what the map lights for "My planned day" (Push: triceps, not biceps). */
  plannedFocus?: MuscleGroup[];
  /** The saved setup and length, pre-selected on Q4 and Q1. */
  savedGear: EquipmentChoice;
  savedMinutes: number;
  /** Today's gear and time and the planned day's areas: every answer's default. */
  base: TalkState;
  /** The day these answers build, from the same engine Start runs. */
  preview: (talk: TalkState) => CustomDayPreview | null;
  onStart: (talk: TalkState) => void;
  /** Open or previewing: the screen's other primary steps aside. */
  onActive?: (active: boolean) => void;
  /** (#296) Bumped by Switch's "Sore or hurt? Plan today with me": opens at the first question. */
  openAsk?: number;
  /** (#302) The body map's shading on the Train question: muscles trained in the last 72 h. */
  shade?: Shade;
  /**
   * (#430) A request from the centre Ask: `voice` opens the mic sheet under the Ask title, `text` builds
   * from a typed sentence exactly as a spoken one would. Handled once per id; `onAskHandled` clears it.
   */
  ask?: TalkAsk | null;
  onAskHandled?: (id: number) => void;
  /** (#430) Voice was refused or is missing: the centre Ask shows its question mark from then on. */
  onMicBlocked?: (reason: BlockedReason) => void;
  /**
   * (ship-fix, P0-1) The coach's reading of a typed or spoken message from the lifter's own data. A reply is
   * shown instead of building a day; null means a plan request, which builds as before.
   */
  reply?: (text: string) => TalkReply | null;
  /** (Nutrition P3) Log, Undo and Edit for a `nutrition-log` reply. */
  nutritionLog?: NutritionLogActions;
}

export interface TalkAsk {
  id: number;
  kind: 'voice' | 'text';
  text?: string;
  /** (#440) For `kind: 'voice'`: armed by the caller's own click (the centre Ask has no closer gesture here). */
  recognition?: SpeechRecognitionLike;
}

const QUESTION_TEXT: Record<Question, string> = {
  time: 'How long do you have?',
  sore: 'Anything sore or hurting?',
  train: 'What do you want to train?',
  gear: 'Where are you training?',
};
const minutesLabel = (minutes: number) => `${minutes} min`;

/**
 * "Plan today with me" (#236) on the #193 composer: one question per screen with tap answers,
 * defaults pre-selected, then the day the generator builds from them. "Or just tell me" fills the
 * same answers from a sentence. Answers are chip taps over the text (`composeTalk`), so every way
 * of answering builds the same day. (#426) The mic is a second way to fill that same sentence —
 * `VoiceSheet` only transcribes; it never parses on its own.
 */
export default function TodayTalk({ profile, plannedName, plannedAreas, plannedFocus, savedGear, savedMinutes, base, preview, onStart, onActive, openAsk = 0, shade = {}, ask = null, onAskHandled, onMicBlocked, reply, nutritionLog }: Props) {
  const [step, setStep] = useState<Question | 'summary' | null>(null);
  const [text, setText] = useState('');
  // Answers sit on top of the text, so typing more never undoes them (see `tapsAfterEdit`).
  const [taps, setTaps] = useState<Taps>(NO_TAPS);
  // Q2 "It hurts", and the text "It's only soreness" answered: other text with pain stops again.
  const [pain, setPain] = useState(NO_PAIN_ANSWER);
  const [built, setBuilt] = useState<{ talk: TalkState; day: CustomDayPreview } | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  // (#426) A start error, unsupported API, a permission denial, or a dead recognizer (#440 stall
  // watchdog) hides the mic for the rest of this session; chips are never affected.
  const [micBlocked, setMicBlocked] = useState(false);
  // (iOS Home Screen voice fix) The reason, so the hint below never leaves a dead mic button with
  // no explanation; chips/typing are always right there under it either way.
  const [micBlockReason, setMicBlockReason] = useState<BlockedReason | null>(null);
  // Home Strength runs as an iOS Home Screen app; that context can't do speech recognition at all
  // (a long-standing WebKit restriction), so a failure there gets its own, accurate hint.
  const standalone = typeof window === 'undefined' ? false : currentDevice().standalone;
  const voiceRecognitionRef = useRef<SpeechRecognitionLike | undefined>(undefined);
  // (ship-fix, P0-1) The coach's answer to the last message, shown in place of a built day.
  const [answered, setAnswered] = useState<{ text: string; reply: TalkReply; id: number } | null>(null);
  const answerSeq = useRef(0);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const said = composeTalk(base, text, taps);
  const talk = { ...said, pain: painStops(pain, text, said.pain) };
  const answer = (tap: Parameters<typeof answerPain>[1]) => setPain(answerPain(pain, tap, text));

  // Layout effect: the tab bar hides in the same frame the planner opens, never painted under step 1.
  useLayoutEffect(() => {
    onActive?.(step !== null);
    return () => onActive?.(false);
  }, [step, onActive]);
  useLayoutEffect(() => {
    if (answered) titleRef.current?.focus();
  }, [answered]);
  // (#439) Focus the step's own heading synchronously, in the same commit as the step change, not
  // on a later animation frame: a `requestAnimationFrame` callback here could still be pending when
  // a tap (or a test's `.focus()`) lands on the new step's own text box right after the step opens,
  // and firing afterwards would steal focus back off it.
  useLayoutEffect(() => {
    if (step !== null) titleRef.current?.focus();
  }, [step]);
  // (#296) Asked from Switch: open at Q1, after the sheet has closed.
  const [seenAsk, setSeenAsk] = useState(openAsk);
  if (seenAsk !== openAsk) {
    setSeenAsk(openAsk);
    setStep('time');
    setBuilt(null);
  }
  useEffect(() => {
    if (openAsk === 0) return;
    requestAnimationFrame(() => {
      titleRef.current?.scrollIntoView({ block: 'nearest' });
      titleRef.current?.focus();
    });
  }, [openAsk]);
  // Gear or time changed in another sheet: that newer choice shows through the answers.
  const baseKey = `${base.equipment}:${base.minutes}`;
  const [seenBase, setSeenBase] = useState(baseKey);
  if (seenBase !== baseKey) {
    setSeenBase(baseKey);
    setTaps({ areas: taps.areas });
  }

  const go = (next: Question | 'summary' | null) => {
    setStep(next);
    if (next !== 'summary') setBuilt(null);
  };
  const answerFor = (value: string): boolean => {
    const found = value.trim() ? reply?.(value) : null;
    if (!found) return false;
    answerSeq.current += 1;
    setAnswered({ text: value.trim(), reply: found, id: answerSeq.current });
    setText('');
    setStep(null);
    setBuilt(null);
    setVoiceOpen(false);
    return true;
  };
  /** Build from the answers so far; pain or nothing to train sends the lifter to that question instead. */
  const build = () => {
    if (answerFor(text)) return;
    if (talk.pain) return go('sore');
    if (talk.train.length === 0) return go('train');
    const day = preview(talk);
    if (!day) return;
    setBuilt({ talk, day });
    go('summary');
  };
  const say = (value: string) => {
    setTaps(tapsAfterEdit(taps, text, value));
    setText(value);
  };
  const close = () => {
    setStep(null);
    setBuilt(null);
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.tt-open')?.focus());
  };

  // (#426) Voice is a second way to fill the same taps/text the chips and typing already fill;
  // each handler seeds them from the transcript and then reuses the exact path that already
  // existed (go/build/preview), so a voice-built day is never built by different logic.
  const voiceConfirm = (transcript: string) => {
    if (answerFor(transcript)) return;
    const nextTaps = tapsAfterEdit(taps, text, transcript);
    const said = composeTalk(base, transcript, nextTaps);
    const finalTalk = { ...said, pain: painStops(pain, transcript, said.pain) };
    setTaps(nextTaps);
    setText(transcript);
    setVoiceOpen(false);
    if (finalTalk.pain) return go('sore');
    if (finalTalk.train.length === 0) return go('train');
    const day = preview(finalTalk);
    if (!day) return;
    setBuilt({ talk: finalTalk, day });
    go('summary');
  };
  const voiceEditSlot = (question: Question, transcript: string) => {
    setTaps(tapsAfterEdit(taps, text, transcript));
    setText(transcript);
    setVoiceOpen(false);
    go(question);
  };
  const voicePain = (transcript: string) => {
    setTaps(tapsAfterEdit(taps, text, transcript));
    setText(transcript);
    setVoiceOpen(false);
    go('sore');
  };
  const voiceFallback = () => {
    setVoiceOpen(false);
    go('time');
  };

  // (#430) The centre Ask hands its request here once, so a typed or spoken answer runs the very path
  // the composer's own mic and text run. Never touches an open workout: it only builds a preview.
  const [voiceAsked, setVoiceAsked] = useState(false);
  const handledAsk = useRef(0);
  useEffect(() => {
    if (!ask || handledAsk.current === ask.id) return;
    handledAsk.current = ask.id;
    if (ask.kind === 'voice') {
      setStep(null);
      setBuilt(null);
      voiceRecognitionRef.current = ask.recognition;
      setVoiceAsked(true);
      setVoiceOpen(true);
    } else if (ask.text) {
      voiceConfirm(ask.text);
    }
    onAskHandled?.(ask.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask?.id]);

  if (answered?.reply.kind === 'nutrition-log' && nutritionLog) {
    return (
      <section className="t7-card tt" aria-label="Log food">
        <span className="tt-badge">Nutrition</span>
        <h2 ref={titleRef} tabIndex={-1}>Log food</h2>
        <p className="tt-hint">You asked: “{answered.text}”</p>
        {/* Edit also clears the proposal, so closing Custom entry never leaves a second "Log …?" behind (no double log). */}
        <NutritionLogPill key={answered.id} result={answered.reply.result} onClose={() => setAnswered(null)}
          actions={{ ...nutritionLog, edit: (proposal) => { nutritionLog.edit(proposal); setAnswered(null); } }} />
      </section>
    );
  }

  if (answered && answered.reply.kind !== 'nutrition-log') {
    const { reply: said, text: asked } = answered;
    return (
      <section className="t7-card tt" aria-label="Coach answer">
        <span className="tt-badge">{said.kind === 'unsure' ? 'Not something I can answer' : said.kind === 'swap' ? 'Workout controls' : 'From your own data'}</span>
        <h2 ref={titleRef} tabIndex={-1}>{said.title}</h2>
        <p className="tt-hint">You asked: “{asked}”</p>
        <div className="tt-why">
          {said.lines.map((line) => <p key={line}>{line}</p>)}
        </div>
        {/* Flows after the answer (not pinned): a long answer is never hidden behind its own buttons. */}
        <div className="tt-bar tt-bar--flow">
          <button type="button" className="pill-primary" onClick={() => { setAnswered(null); go('time'); }}>Plan today with me</button>
          <button type="button" className="secondary" onClick={() => setAnswered(null)}>Done</button>
        </div>
      </section>
    );
  }

  if (step === null) {
    const micAvailable = !micBlocked && voiceSupported();
    return (
      // (design P1) One row: the hero already names the day, so the badge and the explainer go.
      <section className="t7-card tt tt--closed" aria-label="Plan today with me">
        <div className="tt-open-row">
          <button type="button" className="tt-open" onClick={() => { track('plan-today'); go('time'); }}>
            <span>
              <b>Plan today with me</b>
            </span>
            <Icon name="chevron_right" size={22} />
          </button>
          {micAvailable && (
            <button
              type="button"
              className="tt-mic"
              aria-label="Plan by voice"
              onClick={() => {
                track('plan-today');
                // (#440) Armed right here, inside the real tap: WebKit needs `start()` (it drives
                // `getUserMedia`) inside the gesture itself, not after this component re-renders.
                let armed: SpeechRecognitionLike | null;
                try {
                  armed = armRecognition();
                } catch {
                  setMicBlocked(true);
                  setMicBlockReason('error');
                  onMicBlocked?.('error');
                  return;
                }
                if (!armed) {
                  setMicBlocked(true);
                  setMicBlockReason('unsupported');
                  onMicBlocked?.('unsupported');
                  return;
                }
                voiceRecognitionRef.current = armed;
                setVoiceAsked(false);
                setVoiceOpen(true);
              }}
            >
              <Icon name="mic" size={18} />
            </button>
          )}
        </div>
        {/* (#506) The iOS Home Screen app never answers speech recognition: say so once, type first.
            Not an "open in Safari" link: Safari keeps separate storage, so it opens an empty app. */}
        {!micBlocked && voiceHeldBack() && (
          <p className="tt-hint">Voice works in Safari, not the Home Screen app. Type here instead.</p>
        )}
        {micBlocked && (
          <p className="tt-hint">
            {standalone
              ? 'Voice needs Safari — type instead.'
              : micBlockReason === 'denied'
                ? 'Mic access is off for this site — type your answer instead.'
                : "Voice isn't working right now — type your answer instead."}
          </p>
        )}
        {voiceOpen && (
          <VoiceSheet
            base={base}
            profile={profile}
            taps={taps}
            text={text}
            recognition={voiceRecognitionRef.current}
            onAnswer={answerFor}
            onConfirm={voiceConfirm}
            onEditSlot={voiceEditSlot}
            onPain={voicePain}
            onFallback={voiceFallback}
            onBlocked={(reason) => {
              setVoiceOpen(false);
              setMicBlocked(true);
              setMicBlockReason(reason);
              onMicBlocked?.(reason);
            }}
            onClose={() => { setVoiceOpen(false); setVoiceAsked(false); }}
            askTitle={voiceAsked ? ASK_TITLE : undefined}
          />
        )}
      </section>
    );
  }

  const gear = gearLabel(talk.equipment, profile);
  const line = talk.pain ? 'You mentioned pain. Nothing will be built around it.' : planLine(talk, plannedName, plannedAreas, gear);

  if (step === 'summary' && built) {
    const { day } = built;
    return (
      <section className="t7-card tt" aria-label="Today's workout preview">
        <div className="tt-pv-head">
          <div>
            <span className="tt-badge">Today only · {day.gear}</span>
            <h2 className="tt-pv-title" ref={titleRef} tabIndex={-1}>{day.title}</h2>
          </div>
          <span className={`t7-state t7-state--${day.status}`}>
            {day.status === 'ready' ? 'Ready' : day.status === 'limited' ? 'Limited' : 'Not enough equipment'}
          </span>
        </div>
        <p className="tt-line">{planLine(built.talk, plannedName, plannedAreas, gearLabel(built.talk.equipment, profile))}</p>
        <div className="tt-meta">
          <p><b>{day.approx ? '≈' : ''}{day.minutes}</b><small>min</small></p>
          <p><b>{day.sets}</b><small>sets</small></p>
          <p><b>{day.exercises.length}</b><small>exercises</small></p>
        </div>
        <div className="tt-why">
          {day.why.map((why) => <p key={why.label}><b>{why.label}</b> {why.text}</p>)}
        </div>
        {built.talk.notices.map((notice) => <p key={notice.kind} className="tt-warn">{noticeText(notice)}</p>)}
        <ul className="tt-list">
          {day.exercises.map((exercise) => (
            <li key={exercise.exerciseId} className="tt-ex">
              <span>
                <b>{exercise.name}{exercise.lead && <span className="tt-tag">Main lift</span>}</b>
                <span className="tt-ex__meta">{exercise.muscle} · rest {restLabel(exercise.restSeconds)}</span>
              </span>
              <span className="tt-ex__sets">{exercise.sets} × {exercise.reps}</span>
            </li>
          ))}
        </ul>
        {day.described && (
          <div className="tt-week">
            <b>{plannedName} moves to your next session</b>
            <span>Your weekly plan keeps every day; nothing is lost.</span>
          </div>
        )}
        {/* (#256) The planner's own action bar: pinned to the bottom while the tab bar steps aside. */}
        <div className="tt-bar">
          <button type="button" className="pill-primary" onClick={() => onStart(built.talk)} disabled={day.exercises.length === 0}>
            Start workout
          </button>
          <button type="button" className="secondary" onClick={() => go('time')}>Change answers</button>
        </div>
      </section>
    );
  }

  const question = step === 'summary' ? 'time' : step;
  const index = QUESTIONS.indexOf(question);
  const last = index === QUESTIONS.length - 1;
  const left = talk.skip;
  const offered = AREAS.filter((area) => !left.includes(area));
  const planned = isPlannedPick(talk, plannedAreas);
  // Pain stops at Q2; nothing to train stops at Q3 and Q4. Q1 always moves on, so text pain reaches its stop.
  const blocked = (question !== 'time' && talk.pain) || ((question === 'train' || question === 'gear') && talk.train.length === 0);

  return (
    <section className="t7-card tt" aria-label="Plan today with me">
      <div>
        <span className="tt-badge">Step {index + 1} of {QUESTIONS.length}</span>
        <h2 ref={titleRef} tabIndex={-1}>{QUESTION_TEXT[question]}</h2>
        <p className="sr-only" aria-live="polite">{line}</p>
      </div>

      {question === 'time' && (
        <>
          <div className="tt-chips" role="group" aria-label="Time">
            {timeChoices(savedMinutes, talk.minutes).map((minutes) => (
              <button key={minutes} type="button" className="tt-chip" aria-pressed={talk.minutes === minutes}
                onClick={() => setTaps({ ...taps, minutes })}>{minutesLabel(minutes)}</button>
            ))}
          </div>
          {talk.notices.map((notice) => <p key={notice.kind} className="tt-warn">{noticeText(notice)}</p>)}
          <div className="tt-tell">
            <label htmlFor="tt-say" className="tt-hint">Or just tell me</label>
            <textarea
              id="tt-say"
              className="tt-say"
              rows={2}
              value={text}
              placeholder="30 min, sore legs, upper body"
              onChange={(event) => say(event.target.value)}
            />
            {text.trim() && (
              <button type="button" className="secondary" onClick={build}>Plan from what I said</button>
            )}
          </div>
        </>
      )}

      {question === 'sore' && (
        <>
          <div className="tt-chips" role="group" aria-label="Sore or hurting">
            <button type="button" className="tt-chip" aria-pressed={left.length === 0 && !talk.pain}
              onClick={() => { setTaps(nothingSore(base, text, taps)); answer('nothing'); }}>Nothing</button>
            {AREAS.map((area) => (
              <button key={area} type="button" className="tt-chip tt-chip--skip" aria-pressed={left.includes(area)}
                onClick={() => setTaps(toggleSore(base, text, taps, area))}>{area}</button>
            ))}
            <button type="button" className="tt-chip tt-chip--skip" aria-pressed={talk.pain}
              onClick={() => answer('hurts')}>It hurts (pain)</button>
          </div>
          {talk.pain ? (
            <p className="tt-stop" role="alert">
              <b>You mentioned pain.</b> I can work around soreness, not pain. {PAIN_CHECK}
              <button type="button" className="secondary" onClick={() => answer('soreness')}>It's only soreness</button>
            </p>
          ) : left.length > 0 ? (
            <p className="tt-hint">I'll leave out {left.join(', ').toLowerCase()} today.</p>
          ) : null}
        </>
      )}

      {question === 'train' && (
        <>
          <BodyMap selected={talkMapMuscles(talk.train, planned, plannedFocus)} shade={shade} areas={offered}
            onToggle={(area) => setTaps(toggleTrain(base, text, taps, area, plannedAreas))} />
          <div className="tt-chips" role="group" aria-label="Train">
            <button type="button" className="tt-chip" aria-pressed={planned}
              onClick={() => setTaps(pickPlanned(base, text, taps, plannedAreas))}>My planned day ({plannedName})</button>
            {offered.map((area) => (
              <button key={area} type="button" className="tt-chip" aria-pressed={!planned && talk.train.includes(area)}
                onClick={() => setTaps(toggleTrain(base, text, taps, area, plannedAreas))}>{area}</button>
            ))}
          </div>
          {left.length > 0 && <p className="tt-hint">Not offered: {left.join(', ')}. {talk.sore.length ? 'Sore wins today.' : 'You said skip.'}</p>}
          {talk.train.length === 0 && <p className="tt-warn">{left.length ? 'Everything you planned is left out. ' : ''}Pick at least one area to train.</p>}
        </>
      )}

      {question === 'gear' && (
        <div className="tt-chips" role="group" aria-label="Gear">
          {gearChoices(savedGear, talk.equipment).map((choice) => (
            <button key={choice} type="button" className="tt-chip" aria-pressed={talk.equipment === choice}
              onClick={() => setTaps({ ...taps, equipment: choice })}>
              {gearLabel(choice, profile)}{choice === savedGear ? ' (saved)' : ''}
            </button>
          ))}
        </div>
      )}

      <div className="tt-bar">
      <div className="tt-nav">
        <button type="button" className="secondary" aria-label={index === 0 ? undefined : 'Previous question'}
          onClick={() => (index === 0 ? close() : go(QUESTIONS[index - 1]))}>
          {index === 0 ? 'Cancel' : 'Back'}
        </button>
        <button type="button" className="pill-primary" disabled={blocked}
          onClick={() => {
            // A message typed in "Or just tell me" is read before Next moves on, never silently skipped.
            if (question === 'time' && answerFor(text)) return;
            if (last) build();
            else go(QUESTIONS[index + 1]);
          }}>
          {last ? 'Build my day' : 'Next'}
        </button>
      </div>
      {!last && (
        <button type="button" className="link-btn tt-skip" onClick={build}>
          Skip the rest and build it
        </button>
      )}
      </div>
    </section>
  );
}

