import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { programmedSet, prTarget } from '../lib/prTarget';
import { useWakeLock } from '../lib/wakeLock';
import { loadModeOf, NEEDS_LOAD_REASON, needsLoad, repsTarget, setUnit } from '../data/flagship';
import { exerciseById } from '../data/exercises';
import { isLibraryId, libraryExerciseById, libraryFamily, libraryLoadEquipment } from '../data/library';
import { noWeightLine } from '../lib/addFromLibrary';
import { MAX_NOTE } from '../lib/notes';
import './exercises.css';
import { elapsedMs, idleState, restRemaining, sessionProgress } from '../lib/session';
import { lastNote } from '../lib/notes';
import { canMoveLater, pairRound, pairedPendingIndex, PAIR_SWITCH_SECONDS, partnerOf } from '../lib/supersets';
import './supersets.css';
import { cancelRestCue, isRestMuted, playRestCue, primeRestAudio, restEnded, setRestMuted, shouldCue } from '../lib/restCue';
import { bestCompletedSet, exerciseInWorkout, lastPerformance } from '../lib/plan';
import { firstTimeLoaded, plannedLoad } from '../lib/liveProgression';
import { nearestLoad, suggestedFirstLoad } from '../lib/firstLoad';
import { availableLoads, exercisePerformances } from '../lib/progression';
import { setCallout } from '../lib/setCallout';
import { weightSteps } from '../lib/weightSteps';
import { repsCap } from '../lib/validate';
import { calibrationInputValue, loadLimitMessage, loadValue, repsLimitMessage, typedLoad, typedReps, unitLabel } from '../lib/units';
import { restClockLabel, restRole, restRuleText } from '../lib/sessionTime';
import { leadCompoundId } from '../lib/progression';
import { undoSecondsLeft } from '../lib/logUndo';
import type { LogUndo } from '../lib/logUndo';
import { BAR, GENERAL_WARM_UP_TEXT, generalWarmUpMinutes, liveRampBurst, rampExerciseIndex, rampSets, rampWorking, setWarmUpChecks, showsGeneralWarmUp, warmUpChecks } from '../lib/warmUp';
import type { WarmUpChecks } from '../lib/warmUp';
import type { Experience, Goal, MuscleGroup, PerformedSet, Profile, Unit, WorkoutExercise, WorkoutRecord } from '../types';
import Demo from '../components/ui/Demo';
import PhotoFallback from '../components/ui/PhotoFallback';
import HowTo from '../components/ui/HowTo';
import Sheet from '../components/ui/Sheet';
import Icon from '../components/ui/Icon';
import { NoticeCard } from '../components/ui/Notices';
import { HelpIcon, MoreIcon } from '../components/ui/Icons';

interface Props {
  session: WorkoutRecord;
  history: WorkoutRecord[];
  now: number;
  /** The profile's confirmed loads by equipment: the rack a logged load is compared with. */
  profileLoads?: Profile['loads'];
  /** The setup's dumbbell rack (a hotel gym's on Travel); only the #300 ramp rows read it, never the set cells. */
  rampLoads?: number[];
  /** Only the user's confirmed loads; the first-weight step never offers the example rack. */
  calibrationLoads?: number[];
  /** The profile's level: the first-weight step starts from a load suggested for it (#116). Absent, it suggests nothing. */
  experience?: Experience;
  /** Display unit. Records stay in kilograms. */
  unit: Unit;
  /** One factual reason per exercise for today's computed target. */
  targetNotes?: Record<string, string>;
  /** Rest after a set, per exercise in session order, by role (#132). */
  rests?: number[];
  /** (#88) Supersets as index pairs: they alternate set by set. Empty: every exercise runs straight. */
  pairs?: [number, number][];
  /** #165: exercises ready to go heavier, keyed to last time's load (the floor for the next pick). */
  goHeavier?: Record<string, number>;
  /** (S15, #522) Exercises the planner stepped down today (deload, stall, comeback): no PR target on them. */
  stepDowns?: Record<string, boolean>;
  /** (S15, #522) Muscle groups the lifter called sore today: an exercise on them gets no PR target. */
  sore?: MuscleGroup[];
  /** (S15, #522) Skip rest, or start the next set once rest is over: the rest clock stops. */
  onSkipRest?: () => void;
  onMinimize: () => void;
  onFinish: () => void;
  /**
   * (#430, spec 7) Ask mid-workout: the logger has no tab bar, so its header carries the centre button's
   * Ask (same name, same icon). It opens the mid-workout Ask sheet; absent, no Ask shows.
   */
  ask?: { onAsk: () => void; voiceBlocked: boolean };
  onUpdateSet: (exerciseIndex: number, setIndex: number, patch: Partial<PerformedSet>, how?: SetEdit) => void;
  /** (S15, #522 review 1) Cancel on the edit card: restore `from` and the sets not yet logged, `opened`, exactly. */
  onCancelEdit?: (exerciseIndex: number, setIndex: number, exerciseId: string, from: { weight: number; reps: number },
    opened: { index: number; weight: number; reps: number }[]) => void;
  /**
   * (#327) A weight more than 10% over last time, held on the set typed: its Heads-up shows under that
   * row, next to the field the phone keeps in view, with its one action.
   */
  held?: { exerciseIndex: number; setIndex: number; text: string; onApply: () => void; onDismiss: () => void } | null;
  /**
   * The exercise id lets the handler refuse a tap rendered against a since-changed session. `weight`:
   * the suggested start the empty cell showed (#309), written to that set before it is logged.
   */
  onLogSet: (exerciseIndex: number, setIndex: number, exerciseId: string, weight?: number) => void;
  onToggleRestPause: () => void;
  onOpenActions: (exerciseIndex: number, mode?: 'instructions' | 'history') => void;
  /** (#151) Opens Replace for the remaining sets straight from the quick-action row. */
  onReplace?: (exerciseIndex: number) => void;
  /** (#369) One tap: this exercise moves to Skipped today, the same as Remove today's remaining work. */
  onLater?: (exerciseIndex: number) => void;
  onReturn: (exerciseIndex: number) => void;
  /** (#557) Each exercise's planned rest, before today's Change rest: the sheet's "planned" and the reason line read it. */
  plannedRests?: number[];
  goal?: Goal;
  /** (#557) The last Log's Undo, while it still shows (8 s for a set, until Next for an exercise's last set). */
  undo?: LogUndo | null;
  onUndo?: () => void;
  /** (#557) The exercise whose last set was just logged: it stays on screen until Next. Null when nothing is held. */
  holdIndex?: number | null;
  onNext?: () => void;
  /** (#557) Change rest for one exercise, today only: -30, 0 or +30 seconds from planned. */
  onChangeRest?: (exerciseId: string, shift: number) => void;
  /** (#432) An added library row's optional note, saved as it is typed (this workout's note on it). */
  onNote?: (exerciseIndex: number, exerciseId: string, text: string) => void;
}

function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function restClock(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** "4 × 12" or "2 × 45s"; a mixed prescription lists its reps rather than claim one number. */
function shortTarget(entry: WorkoutExercise): string {
  const reps = entry.planned.map((set) => set.reps);
  const same = reps.length > 0 && reps.every((value) => value === reps[0]);
  const seconds = setUnit(entry.exerciseId) === 'seconds' ? 's' : '';
  return same ? `${reps.length} × ${reps[0]}${seconds}` : repsTarget(entry.exerciseId, reps.length, entry.planned) ?? '';
}

/**
 * `revert`: the keystroke was refused or emptied the cell; the handler undoes its burst (#309 review 2).
 * `prefill`: the suggested start the empty cell showed, the base of the "Big jump" heads-up (#306).
 */
export interface SetEdit {
  revert?: 'refused' | 'emptied';
  prefill?: number;
  /** (#371) A − or + tap: the same burst as typing, but its Undo also puts the tapped set back. */
  step?: boolean;
}

/**
 * What a cell does with a keystroke: null keeps the typed text; 'block' ignores the keystroke (the text
 * stays as it was, nothing is saved); 'reset' shows the stored value again, selected, so the next key
 * replaces it rather than appending to it (#309 review 2).
 */
type CellAnswer = null | 'block' | 'reset';

/**
 * A set's weight or reps, typed in its own cell (#309). Away from focus it shows the stored value;
 * while focused it shows exactly what was typed, so a value is never reformatted mid-keystroke.
 * `typed` is true for a key typed on the keyboard, false for a paste, autofill or drop.
 */
function SetCell({ id, label, shown, inputMode, enterKeyHint, empty, onText, onEnter, onFocusChange }: {
  id: string;
  label: string;
  shown: string;
  inputMode: 'decimal' | 'numeric';
  enterKeyHint: 'next' | 'done';
  empty: boolean;
  onText: (text: string, typed: boolean) => CellAnswer;
  onEnter: (input: HTMLInputElement) => void;
  /** Called with true on focus and false on blur: the cell's typing burst begins and ends (#326). */
  onFocusChange?: (focused: boolean) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  /** Set by a reset; the render it causes selects the stored value it shows. */
  const selectNext = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!selectNext.current) return;
    selectNext.current = false;
    input.current?.select();
  });
  return (
    <input ref={input} id={id} type="text"
      // (#380 review 1) A load of 5 or more characters ("102.5") takes the tighter style that fits at 360.
      className={`lg-cell lg-input${empty ? ' lg-cell--empty' : ''}${(text ?? shown).length > 4 ? ' lg-input--long' : ''}`}
      inputMode={inputMode} enterKeyHint={enterKeyHint} autoComplete="off" aria-label={label}
      placeholder="—" value={text ?? shown} data-wide={(text ?? shown).length >= 4 ? '' : undefined}
      data-len={(text ?? shown).length}
      onFocus={(event) => { setText(shown); event.currentTarget.select(); onFocusChange?.(true); }}
      onChange={(event) => {
        const typed = event.target.value.replace(',', '.');
        const answer = onText(typed, (event.nativeEvent as InputEvent).inputType === 'insertText');
        if (answer === 'block') return;
        if (answer === 'reset') {
          // While focused the cell shows `text`, so drop it to show the stored value, then select it.
          selectNext.current = true;
          setText(null);
          return;
        }
        setText(typed);
      }}
      onBlur={() => { setText(null); onFocusChange?.(false); }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        onEnter(event.currentTarget);
      }} />
  );
}

export default function TrainScreen({
  session,
  history,
  now,
  profileLoads = {},
  rampLoads = [],
  calibrationLoads = [],
  experience,
  unit,
  targetNotes,
  rests = [],
  plannedRests = [],
  goal,
  undo = null,
  onUndo,
  holdIndex = null,
  onNext,
  onChangeRest,
  pairs = [],
  goHeavier = {},
  stepDowns = {},
  sore = [],
  onSkipRest,
  onMinimize,
  onFinish,
  ask,
  onUpdateSet,
  onCancelEdit,
  held = null,
  onLogSet,
  onToggleRestPause,
  onOpenActions,
  onReplace,
  onLater,
  onNote,
  onReturn,
}: Props) {
  useWakeLock();
  // (#379) The photo: a tap opens the how-to player, a 0.5 s hold the chips' menu (and not the tap).
  const [howTo, setHowTo] = useState<WorkoutExercise | null>(null);
  const [hold, setHold] = useState(false);
  const holdTimer = useRef(0);
  const holding = useRef(false);
  const release = () => clearTimeout(holdTimer.current);
  useEffect(() => () => clearTimeout(holdTimer.current), []);
  // The hold's release lands on the menu, not the photo: closing the menu ends the hold (review 1).
  const closeHold = () => { holding.current = false; setHold(false); };
  // (#557) The exercise jump list and the Change rest sheet; the exercise the lifter jumped to (in memory only).
  const [sheet, setSheet] = useState<'jump' | 'rest' | null>(null);
  const [restDraft, setRestDraft] = useState(0);
  const [jump, setJump] = useState<{ sessionId: string; index: number } | null>(null);
  // (#557) "Welcome back": the logger opened with a rest still running and work already logged.
  const [welcome, setWelcome] = useState(() => restRemaining(session, now) > 0 && session.exercises.some((entry) => entry.performed.some((set) => set.done)));
  /**
   * Set cells (`calibrationKey:setIndex`) whose suggested start the lifter cleared: they stay empty for
   * this visit. Nothing is stored (owner, #315 item 12): after a reload the muted suggestion shows again,
   * and it reaches the record only when a set is logged with it.
   */
  const [cleared, setCleared] = useState<string[]>([]);
  /** A refused keystroke's message, under the row it was typed in. */
  const [refusal, setRefusal] = useState<{ key: string; text: string } | null>(null);
  /**
   * (#326) While set 1's weight cell is focused, the load it showed when focus began: the ramp rows read
   * it until blur, so typing 135 to 140 ("1", "14", "140") never adds or removes a row. Keyed by session,
   * slot and exercise, so a swap or another session never inherits it. In memory only.
   */
  const [rampBurst, setRampBurst] = useState<{ key: string; kg: number } | null>(null);
  /** After the focused control unmounts, focus moves here (an element id, or 'log' for the card's Log button) instead of <body>. */
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    // The card's Log button; a set with no load yet offers its weight cell. After the last set, Finish.
    const element = target === 'log'
      ? document.querySelector<HTMLElement>('button.lg-log:not(:disabled)') ?? document.querySelector<HTMLElement>('button.lg-go')
        ?? document.querySelector<HTMLElement>('.lg-focus input.lg-input')
        ?? document.querySelector<HTMLElement>('.finish-btn')
      : document.getElementById(target);
    (element?.matches('button, input') ? element
      : element?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? element?.querySelector<HTMLElement>('button, input'))?.focus();
  });

  // (#327) A held jump's card appears under the row being typed; keep it in view above the dock or
  // keyboard, the way the phone keeps the field in view (its scroll margins include --kb and --vv-top).
  const heldKey = held === null ? null : `${held.exerciseIndex}:${held.setIndex}`;
  useEffect(() => {
    if (heldKey === null) return;
    document.querySelector('.lg-note--held .notice-card')?.scrollIntoView({ block: 'nearest' });
  }, [heldKey]);

  // #300: warm-up checks live in memory for the session; nothing reaches the record.
  // Read by session id every render, so a session replaced under a mounted logger never shows another's checks.
  const [, setWarmTick] = useState(0);
  const warm = warmUpChecks(session.id);
  const updateWarm = (patch: Partial<WarmUpChecks>) => {
    setWarmUpChecks(session.id, { ...warmUpChecks(session.id), ...patch });
    setWarmTick((tick) => tick + 1);
  };
  const warmMinutes = generalWarmUpMinutes(session.durationMin);
  const warmLeft = warm.timerStartedAt === null ? null
    : Math.max(0, Math.ceil(warmMinutes * 60 - (now - warm.timerStartedAt) / 1000));
  // The optional timer running out ticks the warm-up done, derived from the tick like "Rest over".
  if (warmLeft === 0 && !warm.general) updateWarm({ general: true });
  const progress = sessionProgress(session);
  const rest = restRemaining(session, now);
  const restPaused = Boolean(session.restPausedAt);

  const [muted, setMuted] = useState(() => isRestMuted(session.id));
  const [restOver, setRestOver] = useState(false);
  const [prevRest, setPrevRest] = useState(rest);
  const restActive = Boolean(session.restStartedAt);
  const ended = restEnded({ prev: prevRest, remaining: rest, active: restActive, paused: restPaused, muted });
  // Adjusting state during render keeps "Rest over" derived from the tick, not an effect.
  if (prevRest !== rest) setPrevRest(rest);
  if (ended && !restOver) setRestOver(true);
  if (rest > 0 && restOver) setRestOver(false);
  // The render above already advanced prevRest, so the tone reads its own ref.
  const cueFrom = useRef(rest);
  // (#430) A rest that ran out while the phone was locked past suspension never chimes late on return.
  const awake = idleState(session, now) === 'active';
  // (design P1) After the workout's last set there is no next set: no countdown, no chime.
  const allLogged = pairedPendingIndex(session, pairs) < 0;
  useEffect(() => {
    const prev = cueFrom.current;
    cueFrom.current = rest;
    if (awake && !allLogged && shouldCue({ prev, remaining: rest, active: restActive, paused: restPaused, muted })) playRestCue();
  }, [rest, restActive, restPaused, muted, awake, allLogged]);

  // Only unskipped, unfinished work is offered. When nothing is left to log,
  // the trainer shows a review state instead of quietly landing on the last
  // exercise as if it were current.
  // (#88) In a superset the half that is behind is up: A1, B1, A2, B2.
  const pendingIndex = pairedPendingIndex(session, pairs);
  // (#557) Where the lifter jumped to, or the exercise whose last set was just logged (held until Next), else the one still to do.
  const jumpIndex = jump !== null && jump.sessionId === session.id && session.exercises[jump.index] && !session.exercises[jump.index].skipped
    ? jump.index : -1;
  const index = holdIndex !== null && session.exercises[holdIndex] ? holdIndex : jumpIndex >= 0 ? jumpIndex : pendingIndex;
  const exercise = index === -1 ? undefined : session.exercises[index];
  /** The exercise Next goes to: the one still to do, when the screen is on a finished exercise. */
  const upNext = pendingIndex >= 0 && pendingIndex !== index ? session.exercises[pendingIndex] : undefined;
  const round = index === -1 ? null : pairRound(session, index, pairs);
  const partner = index === -1 ? undefined : partnerOf(pairs, index);
  // (#510) What "Rest over" points to: the set that is up now.
  const upSet = exercise ? exercise.performed.findIndex((set) => !set.done) : -1;
  const skippedToday = session.exercises
    .map((entry, entryIndex) => ({ entry, entryIndex }))
    .filter(({ entry }) => entry.skipped);

  /**
   * (#380) The set the card shows: a tapped row's set, in memory only. Null is the next set to log. Cleared
   * on a log, and whenever the exercise on screen, its key or the set itself is no longer there.
   */
  // (S15) `from`: a logged set's values when its row was tapped, and `opened`: the sets not yet logged then,
  // so Cancel puts all of them back (#522 review 1).
  const [focus, setFocus] = useState<{
    key: string; setIndex: number; from?: { weight: number; reps: number }; opened?: { index: number; weight: number; reps: number }[];
  } | null>(null);
  /** (S15) The set table of this exercise key shows every row (its "+N sets" row was tapped). In memory only. */
  const [openList, setOpenList] = useState<string | null>(null);
  // (#432) An added row's note while it is typed: the stored note is trimmed, the field keeps what was typed.
  const [noteDraft, setNoteDraft] = useState<{ key: string; text: string } | null>(null);
  // (#510) After rest runs out, "Rest over" stays on screen until the next set starts.
  const restOverShown = rest === 0 && restOver && restActive;
  const resting = !allLogged && (rest > 0 || restOverShown);
  // (#557) The dock sits in the layout; --lg-dock is its measured height, so a field scrolled into view and a standing
  // toast clear it. It follows the dock as it changes (rest, strips, a wrapped line).
  const dockRef = useRef<HTMLDivElement>(null);
  const hasDock = index !== -1;
  useLayoutEffect(() => {
    const element = dockRef.current;
    const apply = () => {
      document.documentElement.style.setProperty('--lg-dock', `${element?.offsetHeight ?? 0}px`);
      window.dispatchEvent(new Event('resize'));
    };
    apply();
    if (!element || typeof ResizeObserver === 'undefined') return () => document.documentElement.style.setProperty('--lg-dock', '0px');
    const watcher = new ResizeObserver(apply);
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      document.documentElement.style.setProperty('--lg-dock', '0px');
    };
  }, [hasDock]);
  // (#510 review) The 1 s repeat never outlives the rest: it stops when rest is cleared or the logger closes.
  useEffect(() => {
    if (!restActive) cancelRestCue();
  }, [restActive]);
  useEffect(() => cancelRestCue, []);

  const header = (
    <header className="flow-header lg-header">
      <div className="flow-header__inner">
        <button className="flow-back" onClick={onMinimize} aria-label="Minimize workout">
          <Icon name="arrow_back_ios_new" size={22} />
        </button>
        <h1 className="flow-title">{session.name}</h1>
        <div className="flow-header__right">
          {ask && (
            <button type="button" className="flow-ask" onClick={ask.onAsk} aria-label="Ask">
              {ask.voiceBlocked ? <HelpIcon size={22} /> : <Icon name="mic" size={22} />}
            </button>
          )}
          {/* (S15) More: How-to, History and Replace (the exercise's actions sheet), off the card. */}
          {exercise && (
            <button type="button" className="flow-ask flow-more" onClick={() => onOpenActions(index)} aria-label="More" aria-haspopup="dialog">
              <MoreIcon size={22} />
            </button>
          )}
          <button className={exercise ? 'finish-btn' : 'finish-btn finish-btn--quiet'} onClick={onFinish}>
            Finish
          </button>
        </div>
      </div>
      <div className="lg-prog">
        <b className="lg-count">{progress.done} of {progress.total} sets</b>
        <span className="lg-clock">{clock(elapsedMs(session, now))}</span>
      </div>
    </header>
  );

  if (!exercise) {
    return (
      <div className="screen flow-screen">
        {header}

        <div className="flow-body lg-body lg-all" style={{ gap: 14 }}>
          {/* (S15) All logged: the count and time, a summary card, and the one Finish button in the page. */}
          <section className="lg-bigsum" aria-label="Workout summary">
            <h2 className="lg-bigsum__title">
              {session.exercises.length === 0
                ? 'This session has no exercises'
                : progress.skipped > 0 ? 'All remaining work is skipped' : 'Every set is logged'}
            </h2>
            <p className="lg-bigsum__count"><b>{progress.done} of {progress.total}</b> sets logged</p>
            <p className="lg-bigsum__time">{clock(elapsedMs(session, now))} total time</p>
            <p className="data-note">
              {progress.skipped > 0 ? `${progress.skipped} skipped · ` : ''}
              {progress.pending > 0 ? `${progress.pending} not logged · ` : ''}
              {progress.skipped > 0 ? 'Skipping records nothing, and Finish' : 'Finish'} saves only completed sets.
            </p>
          </section>

          {session.exercises.length > 0 && (
            <section className="lg-sum" aria-label="Exercises">
              {session.exercises.map((entry, entryIndex) => {
                const done = entry.performed.filter((set) => set.done);
                const pendingSets = entry.performed.length - done.length;
                // A gear switch splits one exercise into segments (#188): the line is said once, on its
                // last segment, about all of its sets.
                const lastSegment = session.exercises.slice(entryIndex + 1).every((other) => other.exerciseId !== entry.exerciseId);
                const carried = session.exercises.filter((other) => other.exerciseId === entry.exerciseId)
                  .reduce((sum, other) => sum + other.performed.length, 0);
                const best = bestCompletedSet(done);
                const past = bestCompletedSet(exercisePerformances(history, entry.exerciseId, entry.setup ?? 'home')
                  .flatMap((performance) => performance.done).map((row) => ({ ...row, done: true, completedAt: null })));
                const pr = best !== null && past !== null
                  && (best.weight > past.weight + 0.001 || (Math.abs(best.weight - past.weight) < 0.001 && best.reps > past.reps));
                const show = plannedLoad(profileLoads, history, entry.exerciseId, unit);
                const hold = setUnit(entry.exerciseId) === 'seconds';
                const bestText = best === null ? null : best.weight > 0
                  ? `${show(best.weight)} ${unitLabel(unit)} × ${best.reps}${hold ? 's' : ''}` : `${best.reps} ${hold ? 'sec' : 'reps'}`;
                return (
                  <div className="lg-sum__row" key={`${entry.exerciseId}-${entryIndex}`}>
                    <div className="lg-sum__main">
                      <span className="lg-sum__name">{entry.name}</span>
                      <span className="lg-sum__meta">
                        {done.length} of {entry.performed.length} {entry.performed.length === 1 ? 'set' : 'sets'}
                        {entry.skipped ? ' · Skipped' : ''}
                        {!entry.skipped && pendingSets > 0 ? ' · Not logged' : ''}
                        {bestText ? ' · best set' : ''}
                      </span>
                    </div>
                    {pr && <span className="lg-chip">PR</span>}
                    {bestText && <span className="lg-sum__best">{bestText}</span>}
                    {lastSegment && (entry.originalPlannedSets ?? 0) > carried && (
                      <p className="data-note lg-sum__note">
                        Original prescription: {entry.originalPlannedSets} sets. This session carried{' '}
                        {carried}.
                      </p>
                    )}
                    {entry.skipped && pendingSets > 0 && (
                      <button className="pill-quiet lg-sum__return" onClick={() => onReturn(entryIndex)}>
                        Add back {entry.name}
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          <button type="button" className="lg-go lg-go--finish" onClick={onFinish}>
            {progress.done === 0 ? 'End workout' : 'Finish workout'}
          </button>
        </div>
      </div>
    );
  }

  const activeSet = exercise.performed.findIndex((set) => !set.done);
  const mode = loadModeOf(exercise.exerciseId);
  // (#432) An added library row: no demo, its own meta line, and reps-only or seconds-held rows weigh nothing.
  const lib = isLibraryId(exercise.exerciseId);
  const libRow = lib ? libraryExerciseById(exercise.exerciseId) : undefined;
  const family = libraryFamily(exercise.exerciseId);
  const noWeight = lib && mode === 'none';
  const equipment = exerciseById(exercise.exerciseId)?.equipment ?? libraryLoadEquipment(exercise.exerciseId)
    ?? (mode === 'none' ? 'Bodyweight' : 'Dumbbell');
  const weightLabel =
    mode === 'total'
      ? `${unitLabel(unit)} total`
      : mode === 'each'
        ? `${unitLabel(unit)} each`
        : 'bodyweight';
  /** Loads are stored in kilograms; only the readout converts. */
  // One rule for planned and logged loads alike (history holds earlier sessions' typed loads).
  const showWeight = plannedLoad(profileLoads, history, exercise.exerciseId, unit);
  // Only confirmed loads are on the rack; anything else was typed and keeps its value.
  const rack = availableLoads({ loads: profileLoads }, equipment);
  const showActual = (kg: number) => loadValue(kg, unit, rack);
  // A set (pending or saved) at the load the app planned for it reads like the target; an edited one keeps its typed value.
  const showPending = (kg: number, setIndex: number) =>
    Math.abs(kg - (exercise.planned[setIndex]?.weight ?? -1)) < 0.001 ? showWeight(kg) : showActual(kg);
  const last = lastPerformance(history, exercise.exerciseId);
  const previous = last ? exerciseInWorkout(last.workout, exercise.exerciseId)?.done ?? [] : [];
  const holdUnit = setUnit(exercise.exerciseId) === 'seconds';

  // #80: everything a row renders is keyed by exercise, segment and set, so a
  // skip or swap mounts fresh controls instead of reusing another exercise's.
  const exerciseKey = `${exercise.exerciseId}:${index}`;
  const rowKey = (setIndex: number) => `${exerciseKey}:${setIndex}`;
  // (#380) The card's set: the tapped row while it is still there, else the next set to log.
  const focusKey = `${session.id}:${exerciseKey}`;
  const focusLive = focus !== null && focus.key === focusKey && focus.setIndex < exercise.performed.length;
  if (focus !== null && !focusLive) setFocus(null);
  const focused = focusLive ? focus.setIndex : activeSet;
  const calibrationKey = `${session.id}:${index}:${exercise.exerciseId}`;
  // Ready to go heavier (#165): the lifter types the next load up from last time's.
  const floor = goHeavier[exercise.exerciseId];
  const raising = floor !== undefined && exercise.performed[0]?.weight === 0
    && !exercise.performed.some((set) => set.done);
  // First time on a loaded lift (#116): empty weight cells show a suggested start (#309), in the
  // user's own dumbbells when they listed them. It reaches the record only when a set is logged with it.
  // The suggestion stays on empty cells after a set is logged out of order (#309 review 1), and so does
  // the hint line (#513).
  const neverLogged = firstTimeLoaded(exercise, history, { evenIfLogged: true });
  const definition = exerciseById(exercise.exerciseId);
  const table = neverLogged && !raising && experience && definition ? suggestedFirstLoad(definition, experience, unit) : 0;
  const ownDumbbells = equipment === 'Dumbbell' ? calibrationLoads : [];
  const suggested = table > 0 ? (ownDumbbells.length > 0 ? nearestLoad(ownDumbbells, table) ?? table : table) : null;
  const prefill = suggested;
  const perSide = mode === 'each' ? ' each' : '';
  // (#513) One coach line per exercise: it keeps its words once set 1 is logged (the callout under
  // Log set says how that set went), instead of flipping to the generic "First time" note.
  const hint = suggested !== null && neverLogged
    ? `Suggested start ${calibrationInputValue(suggested, unit)} ${unitLabel(unit)}${perSide}. Do 5 easy reps with it, then adjust.`
    : null;
  const coach = raising
    ? `Ready to go heavier. Pick your next ${equipment.toLowerCase()} up from ${calibrationInputValue(floor, unit)} ${weightLabel}, for ${exercise.planned[0]?.reps ?? 0} reps.`
    : hint ?? (neverLogged && mode !== 'none' && family !== 'free'
      ? `First time on this one. Pick a weight you could lift for ${exercise.planned[0]?.reps ?? 10} reps with 2–3 to spare.`
      : targetNotes?.[exercise.exerciseId]);
  // (#372) The lifter's own note from the last finished session with one on this exact exercise.
  const noteLast = lastNote(history, exercise.exerciseId);
  const unitWord = `${unit === 'kg' ? 'kilograms' : 'pounds'}${perSide}`;

  /**
   * A value past the limit (#101, #109). A typed key is capped at the cell: it is never typed, so nothing
   * changes (#309 review 2). Anything else (a paste) is refused, and the burst it ended is undone: every
   * set it carried goes back to what Undo restores, and the cell shows its value again, selected.
   */
  const refuse = (setIndex: number, key: string, message: string, patch: Partial<PerformedSet>, typed: boolean): CellAnswer => {
    setRefusal({ key, text: message });
    if (typed) return 'block';
    onUpdateSet(index, setIndex, patch, { revert: 'refused' });
    return 'reset';
  };
  /** A weight keystroke. An emptied cell undoes its burst; a logged set keeps its load (#103). */
  const typeWeight = (set: PerformedSet, setIndex: number, key: string, text: string, typed: boolean): CellAnswer => {
    const next = typedLoad(text, unit, set.weight);
    if (!next) return 'block';
    if (next.refused) return refuse(setIndex, key, loadLimitMessage(unit), { weight: set.weight }, typed);
    setRefusal(null);
    if (next.kg <= 0) {
      // Clearing a cell drops the suggested start from that cell only: an emptied cell stays empty.
      const cell = `${calibrationKey}:${setIndex}`;
      if (prefill !== null && !cleared.includes(cell)) setCleared((keys) => [...keys, cell]);
      onUpdateSet(index, setIndex, { weight: 0 }, { revert: 'emptied' });
      return null;
    }
    onUpdateSet(index, setIndex, { weight: next.kg }, { prefill: prefill ?? 0 });
    return null;
  };
  /**
   * A reps (or seconds) keystroke. (ISSUE-002) Past the limit it is refused as a whole, typed or pasted:
   * "1000" typed key by key never leaves the "100" before it stored, logged or carried to later sets.
   */
  const typeReps = (set: PerformedSet, setIndex: number, key: string, text: string): CellAnswer => {
    if (!/^\d*$/.test(text)) return 'block';
    const next = typedReps(text, set.reps, repsCap(holdUnit));
    if (next.refused) return refuse(setIndex, key, repsLimitMessage(holdUnit), { reps: set.reps }, false);
    setRefusal(null);
    onUpdateSet(index, setIndex, { reps: next.reps }, next.reps <= 0 ? { revert: 'emptied' } : {});
    return null;
  };

  // (#371) − and + move the card's set by one real step: the same edit (and burst) as typing its weight.
  // (S15) A logged set being edited steps too.
  const stepSet = focused >= 0 && mode !== 'none' && !holdUnit && equipment !== 'Bodyweight'
    ? exercise.performed[focused] : undefined;
  const stepFrom = !stepSet ? 0 : stepSet.weight > 0 ? stepSet.weight
    : prefill !== null && !cleared.includes(`${calibrationKey}:${focused}`) ? prefill : raising ? floor : 0;
  // A dumbbell steps the rack today's gear offers (a Travel gym's hotel rack), as the ramp rows do (#371 review 1).
  // (#389) The steps measure from the cell's own readout, and a stepped-to load reads as an edited set does.
  const cellFrom = !stepSet ? 0 : Number(stepSet.weight > 0 ? showPending(stepSet.weight, focused) : showActual(stepFrom)) || 0;
  const steps = stepSet ? weightSteps({ kg: stepFrom, equipment, available: equipment === 'Dumbbell' ? rampLoads : rack, unit,
    cell: { from: cellFrom, to: (kg) => Number(showActual(kg)) } }) : null;
  const stepTo = (kg: number | null) => {
    if (kg === null) return;
    setRefusal(null);
    onUpdateSet(index, focused, { weight: kg }, { prefill: prefill ?? 0, step: true });
  };

  // #300/#326/#442: whether this slot carries the ramp rows, and the load set 1 shows (its typed load,
  // else the suggested start). Every heavy compound ramps wherever it sits, judged by its own slot.
  const isRampSlot = mode !== 'none' && rampExerciseIndex(session, index);
  // #344: set 1's cell can stop being the ramp cell while still focused (its ✓ keeps focus), and then no
  // blur clears the burst. Drop it here, so a later ramp never starts from a stale burst.
  const burst = liveRampBurst(rampBurst, { key: calibrationKey, isRamp: isRampSlot });
  if (rampBurst !== null && burst === null) setRampBurst(null);
  const setOne = exercise.performed[0];
  const setOneKg = rampWorking({
    setOneKg: setOne?.weight ?? 0,
    suggestedKg: setOne && !setOne.done && prefill !== null && !cleared.includes(`${calibrationKey}:0`) ? prefill : null,
  });


  // The suggested start shows in every empty weight cell still to log; logging writes it to that set.
  const prefillOf = (set: PerformedSet, setIndex: number) =>
    !set.done && set.weight <= 0 && prefill !== null && !cleared.includes(`${calibrationKey}:${setIndex}`) ? prefill : null;
  /** The load a set shows, as its cell or its list row reads it ('' when it has none yet). */
  const weightText = (set: PerformedSet, setIndex: number) => {
    const shownPrefill = prefillOf(set, setIndex);
    return set.weight > 0 ? showPending(set.weight, setIndex) : shownPrefill !== null ? showActual(shownPrefill) : '';
  };
  const repsText = (reps: number, hold: boolean) => (hold ? `${reps}s` : String(reps));
  /** "135 lb × 5", "BW × 12", "20 lb × 30s": what a list row says about its set. */
  const setLine = (weight: string, reps: number, bodyweight: boolean, hold: boolean) =>
    noWeight ? `${reps} ${hold ? 'sec' : 'reps'}`
      : `${bodyweight ? 'BW' : weight ? `${weight} ${unitLabel(unit)}` : '—'} × ${repsText(reps, hold)}`;
  /** (#432) The line under an added row's fields: there is nothing to weigh, or what History will show. */
  const libHelp = !noWeight ? null
    : holdUnit ? `Record how long you held it. History shows ${exercise.performed[focused]?.reps ?? 0} sec.`
      : noWeightLine(libRow?.equipment ?? '');

  // ---------- The card: the focused set's fields and its one button ----------
  const set = exercise.performed[focused] ?? exercise.performed[0];
  const key = rowKey(focused);
  const n = focused + 1;
  const shownPrefill = prefillOf(set, focused);
  const noLoad = needsLoad(exercise.exerciseId) && set.weight <= 0 && shownPrefill === null;
  // An emptied reps (or seconds) cell is never logged as 0 either (#309 review 1).
  const noReps = set.reps <= 0;
  const reason = !set.done && (noLoad || noReps) ? `${key}:reason` : undefined;
  const refused = refusal?.key === key ? `${key}:refused` : undefined;
  const rampCell = focused === 0 && isRampSlot;
  const weightShown = weightText(set, focused);
  // "lb · bar": the load on the card is the empty barbell (#380).
  const onBar = equipment === 'Barbell' && weightShown !== '' && Math.abs(Number(weightShown) - BAR[unit]) < 0.001;
  // (S15) "lb · 5 lb steps" when − and + move by the same amount.
  // (#557 review 1) The −5 / +5 chips name the step now, as the approved render: the unit line stays short.
  const weightUnit = `${unitLabel(unit)}${perSide}${onBar ? ' · bar' : ''}`;
  // (#88) In a superset the card names the half by its place in the pair: A is the first, B the second.
  const pair = round && partner !== undefined ? pairs.find(([a, b]) => a === index || b === index) : undefined;
  const letterOf = (entryIndex: number) => (pair ? (entryIndex === Math.min(...pair) ? 'A' : 'B') : '');
  const letter = letterOf(index);
  // (S9) The set logged last in this session, compared with this exercise's history. Built only while the
  // card offers Log; S15 shows it on the rest panel. Undo or an edit to a logged set recomputes it.
  const latest = set.done ? null : session.exercises.flatMap((entry) => entry.performed
    .filter((row) => row.done && row.completedAt)
    .map((row) => ({ entry, row, at: Date.parse(row.completedAt ?? '') })))
    .reduce<{ entry: WorkoutExercise; row: PerformedSet; at: number } | null>((best, item) => (best === null || item.at >= best.at ? item : best), null);
  const earlierToday = latest
    ? (exerciseInWorkout(session, latest.entry.exerciseId)?.done ?? [])
      .filter((row) => row !== latest.row && Date.parse(row.completedAt ?? '') <= latest.at)
    : [];
  const callout = latest ? setCallout({
    name: latest.entry.name,
    set: latest.row,
    ordinal: earlierToday.length,
    earlierToday,
    sessions: exercisePerformances(history, latest.entry.exerciseId, latest.entry.setup ?? 'home'),
    showLoad: plannedLoad(profileLoads, history, latest.entry.exerciseId, unit),
    unitLabel: unitLabel(unit),
    holds: setUnit(latest.entry.exerciseId) === 'seconds',
    prefix: latest.entry.exerciseId !== exercise.exerciseId,
    // The day it was logged, not render time: a pure render (lint react/purity).
    now: new Date(latest.at),
  }) : null;

  // ---------- S15: the ghost line, and the PR target on the reserved line under Log ----------
  const weighs = !noWeight && mode !== 'none';
  /** "50 × 6", or "12 reps" / "30 sec" with nothing to weigh. */
  const pairText = (kg: number, reps: number, show: (kg: number) => string) =>
    weighs && kg > 0 ? `${show(kg)} × ${holdUnit ? `${reps}s` : reps}` : `${reps} ${holdUnit ? 'sec' : reps === 1 ? 'rep' : 'reps'}`;
  const pastSessions = exercisePerformances(history, exercise.exerciseId, exercise.setup ?? 'home');
  const lastTime = previous.length > 0 ? previous[Math.min(focused, previous.length - 1)] : undefined;
  const best = bestCompletedSet(pastSessions.flatMap((performance) => performance.done)
    .map((row) => ({ ...row, done: true, completedAt: null })));
  const ghost = [
    lastTime ? `Last time ${pairText(lastTime.weight, lastTime.reps, showWeight)}` : null,
    best ? `PR ${pairText(best.weight, best.reps, showWeight)}` : null,
  ].filter(Boolean).join(' · ');
  // This exercise's sets logged so far today, in the order they were logged (every segment of it).
  const segments = session.exercises.filter((entry) => entry.exerciseId === exercise.exerciseId);
  const loggedToday = segments.flatMap((entry) => entry.performed.filter((row) => row.done))
    .sort((a, b) => Date.parse(a.completedAt ?? '') - Date.parse(b.completedAt ?? ''));
  // Condition 5: the time budget trimmed its sets (fewer carried than prescribed), or it trains a sore muscle.
  // An added library row has no muscle list here: any sore muscle today fails it closed.
  const trimmed = (exercise.originalPlannedSets ?? 0) > segments.reduce((sum, entry) => sum + entry.performed.length, 0);
  const soreHit = sore.length > 0 && (definition ? definition.muscles.some((muscle) => sore.includes(muscle)) : true);
  // (#522 review 1, Coach rule) The line judges and shows the set as programmed: stepping never moves it.
  const target = set.done ? null : prTarget({
    set: programmedSet(exercise.planned, focused, { weight: set.weight > 0 ? set.weight : shownPrefill ?? 0, reps: set.reps }, shownPrefill),
    sessions: pastSessions,
    earlierToday: loggedToday,
    deload: Boolean(stepDowns[exercise.exerciseId]),
    pulledBack: trimmed || soreHit,
    showLoad: showWeight,
    unitLabel: unitLabel(unit),
    holds: holdUnit,
    noWeight: !weighs,
  });

  // (#327) A held jump's Heads-up: on the card while it shows the held set, else under that set's row.
  const heldNotice = held !== null && (
    <div className="lg-note lg-note--held" key="held">
      <NoticeCard kind="headsUp" title={held.text} onDismiss={held.onDismiss}
        actions={<button type="button" className="notice-card__fix" onPointerDown={(event) => event.preventDefault()} onClick={held.onApply}>Apply to all</button>} />
    </div>
  );

  /** (S15) − and + on reps: one rep (five seconds on a hold), never below 1, never past the limit. */
  const repStep = holdUnit ? 5 : 1;
  const stepReps = (direction: 1 | -1) => {
    const nextReps = Math.max(1, set.reps + direction * repStep);
    // Stepping down from an old over-cap set (a restored backup) is always allowed; only stepping past the cap is refused.
    if (nextReps === set.reps || (nextReps > set.reps && typedReps(String(nextReps), set.reps, repsCap(holdUnit)).refused)) return;
    setRefusal(null);
    onUpdateSet(index, focused, { reps: nextReps }, { step: true });
  };
  const repWord = holdUnit ? `${repStep} sec` : '1 rep';
  const from = focusLive && focus.from ? focus.from : { weight: set.weight, reps: set.reps };
  const spacer = <span className="lg-step lg-step--none" aria-hidden="true" />;

  const card = (
    <section className={set.done ? 'lg-focus lg-focus--edit' : 'lg-focus'}
      aria-label={letter ? `${letter}${n}, set ${n} of ${exercise.performed.length}` : `Set ${n} of ${exercise.performed.length}`}
      key={`${exerciseKey}:card`}
      // (#380) A field the phone already shows is not scrolled on focus, so reveal it again with its scroll
      // margins: under the sticky top (--lg-top, measured now), and Log (--lg-tail below it, measured now) clear of the
      // keyboard. When field and Log do not both fit, the field wins (fix 2: it is the one being typed).
      onFocus={(event) => {
        const field = event.target;
        document.documentElement.style.setProperty('--lg-top', `${document.querySelector('.lg-header')?.clientHeight ?? 0}px`);
        // (#557) Log is in the dock below the card, which --lg-dock clears: only a small gap sits under the field.
        event.currentTarget.style.setProperty('--lg-tail', '12px');
        requestAnimationFrame(() => field.scrollIntoView({ block: 'nearest' }));
      }}>
      {set.done && (
        <div className="lg-focus__head">
          <h3 className="lg-focus__set">Editing set {n}</h3>
          <span className="lg-chip lg-chip--dark">Logged {pairText(from.weight, from.reps, (kg) => showPending(kg, focused))}</span>
        </div>
      )}
      {/* Reserved: the card keeps its height with no history to show. */}
      <p className="lg-ghost">{ghost || ' '}</p>
      <div className={noWeight ? 'lg-fields lg-fields--one' : 'lg-fields'}>
        {noWeight ? null : mode === 'none' ? (
          <div className="lg-field">
            {spacer}
            <span className="lg-field__num"><span className="lg-cell lg-cell--bw">BW</span><small>bodyweight</small></span>
            {spacer}
          </div>
        ) : (
          <div className="lg-field lg-field--w" role={steps && steps.step > 0 ? 'group' : undefined}
            aria-label={steps && steps.step > 0 ? `Weight steps for set ${n}` : undefined}>
            {steps && steps.step > 0 ? (
              <button type="button" className="lg-step" disabled={steps.down === null} onClick={() => stepTo(steps.down)}
                aria-label={`− ${steps.downBy} ${unitLabel(unit)}`}>
                <span aria-hidden="true">−{steps.downBy}</span>
              </button>
            ) : spacer}
            <label className="lg-field__num">
              <SetCell key={`${key}:weight`} id={`${key}:weight`} label={`Set ${n} weight, ${unitWord}`} shown={weightShown}
                empty={set.weight <= 0} inputMode="decimal" enterKeyHint="next"
                onText={(text, typed) => typeWeight(set, focused, key, text, typed)}
                onEnter={() => document.getElementById(`${key}:reps`)?.focus()}
                onFocusChange={rampCell
                  ? (on) => setRampBurst(on ? { key: calibrationKey, kg: setOneKg } : null)
                  : undefined} />
              <small>{weightUnit}</small>
            </label>
            {steps && steps.step > 0 ? (
              <button type="button" className="lg-step" disabled={steps.up === null} onClick={() => stepTo(steps.up)}
                aria-label={`+ ${steps.upBy} ${unitLabel(unit)}`}>
                <span aria-hidden="true">+{steps.upBy}</span>
              </button>
            ) : spacer}
          </div>
        )}
        {/* (S15) A held jump's Heads-up sits under the load it is about, so with the keyboard up it shows with the field. */}
        {held !== null && held.exerciseIndex === index && held.setIndex === focused && heldNotice}
        <div className="lg-field lg-field--r" role="group" aria-label={`${holdUnit ? 'Seconds' : 'Reps'} steps for set ${n}`}>
          <button type="button" className="lg-step" disabled={set.reps <= 1} onClick={() => stepReps(-1)} aria-label={`− ${repWord}`}>
            <span aria-hidden="true">−</span>
          </button>
          <label className="lg-field__num">
            <SetCell key={`${key}:reps`} id={`${key}:reps`} label={`Set ${n} ${holdUnit ? 'seconds' : 'reps'}`}
              shown={String(set.reps)} empty={false} inputMode="numeric" enterKeyHint="done"
              onText={(text) => typeReps(set, focused, key, text)}
              onEnter={(input) => input.blur()} />
            <small>{noWeight ? (holdUnit ? 'Seconds held' : 'Reps') : holdUnit ? 'sec' : 'reps'}</small>
          </label>
          <button type="button" className="lg-step" onClick={() => stepReps(1)} aria-label={`+ ${repWord}`}>
            <span aria-hidden="true">+</span>
          </button>
        </div>
      </div>
      {libHelp && <p className="lg-help">{libHelp}</p>}
      {lib && onNote && (family === undefined || family === 'none' || family === 'timed' || family === 'free') && (
        <label className="lg-libnote">
          Note (optional)
          <input type="text" maxLength={MAX_NOTE} enterKeyHint="done"
            placeholder={holdUnit ? '30 sec hold, left leg' : libRow?.equipment === 'Bands' ? 'Light band' : ''}
            value={noteDraft?.key === exerciseKey ? noteDraft.text : exercise.note ?? ''}
            onChange={(event) => {
              setNoteDraft({ key: exerciseKey, text: event.target.value });
              onNote(index, exercise.exerciseId, event.target.value);
            }}
            onBlur={() => setNoteDraft(null)}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        </label>
      )}
      {reason && <p className="lg-note" id={reason}>{noLoad ? NEEDS_LOAD_REASON : `Enter ${holdUnit ? 'seconds' : 'reps'} to log this set`}</p>}
      {refused && <p className="lg-note error-text" id={refused} role="alert">{refusal?.text}</p>}
      {/* (S15) The PR target, else the plain prescribed set, under the fields. */}
      {/* (design P1) The plain "Planned 45 lb × 6 reps" line goes: the fields already show it. */}
      {/* (design P1) The plain "Planned 45 lb × 6" line repeats the boxes, so it stays empty, but its reserved
          height stays: a PR target appearing later must not move Log or the set table (#522). */}
      {!set.done && target && (target.kind === 'plain'
        ? <p className="lg-target lg-target--plain" aria-hidden="true" />
        : <p className={`lg-target lg-target--${target.kind}`}>{target.text}</p>)}
    </section>
  );

  // ---------- (#557) Rest lives in the dock; the card is the fields, or nothing once the exercise is done ----------
  const restShown = resting && !focusLive;
  /** A logged set opened for editing: the dock offers Save and Cancel. */
  const editing = focusLive && set.done;
  /** Every set of this exercise is logged (held until Next, or jumped to): no card, the dock offers Next. */
  const exerciseDone = activeSet === -1 && !editing;
  const skipRest = () => {
    cancelRestCue();
    focusNext.current = 'log';
    setWelcome(false);
    onSkipRest?.();
  };
  const calloutLine = callout && (() => {
    // "New best" reads as a lime chip; the line's text stays exactly the S9 wording.
    const cut = callout.kind === 'best' ? callout.text.indexOf(' · ') : -1;
    return (
      <p className={`lg-callout lg-callout--${callout.kind}`} role="status">
        {cut > 0 ? <><span className="lg-chip">{callout.text.slice(0, cut)}</span>{callout.text.slice(cut)}</> : callout.text}
      </p>
    );
  })();

  // ---------- The list: ramp rows, then every set; a row of this exercise is a button into the card ----------
  const tick = (label?: string) => (
    <span className="lg-tick-mark" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <Icon name="check" size={16} />
    </span>
  );
  const setRow = (setIndex: number) => {
    const row = exercise.performed[setIndex];
    const line = setLine(weightText(row, setIndex), row.reps, mode === 'none', holdUnit);
    const isFocus = setIndex === focused;
    // (S15) While rest shows, the set that is up is "Next".
    const upWord = restShown && rest > 0 ? 'Next' : 'Now';
    // (#513) A planned row reads short and muted ("45 × 6"); a logged row keeps its unit and reads strong.
    const shown = row.done || isFocus ? line : line.replace(` ${unitLabel(unit)} ×`, ' ×');
    const state = row.done ? 'lg-li--done' : isFocus ? 'lg-li--now' : 'lg-li--later';
    // (#557) The set just logged keeps a lime tint while its Undo shows.
    const justLogged = undo !== null && undo.exerciseIndex === index && undo.setNumber === setIndex + 1 && row.done;
    // (#380 review 1) The name carries the state the tick or "Now" shows.
    const name = `Set ${setIndex + 1}, ${line}, ${row.done ? 'logged, edit' : isFocus ? upWord.toLowerCase() : 'edit'}`;
    const button = (
      <button type="button" key={rowKey(setIndex)} className={`lg-li ${state}${isFocus && !restShown ? ' lg-li--focus' : ''}${justLogged ? ' lg-li--hit' : ''}`}
        aria-label={name} aria-current={isFocus ? 'true' : undefined}
        onClick={(event) => {
          if (event.detail > 1) return;
          setRefusal(null);
          // During rest (shown, or behind a set on the card), the set that is up opens the card too.
          // (#522 review 1) Tapping the set already open keeps what Cancel puts back.
          if (focusLive && focus.setIndex === setIndex) return;
          setFocus(setIndex === activeSet && !resting ? null
            : { key: focusKey, setIndex, ...(row.done ? {
              from: { weight: row.weight, reps: row.reps },
              opened: exercise.performed.flatMap((other, i) => (other.done ? [] : [{ index: i, weight: other.weight, reps: other.reps }])),
            } : {}) });
        }}>
        <span className="lg-li__n">{letter}{setIndex + 1}</span>
        <span className="lg-li__v">{shown}</span>
        {row.done ? tick(`Set ${setIndex + 1} logged`) : isFocus ? <span className="lg-li__now">{upWord}</span> : <span className="lg-li__ghost" />}
      </button>
    );
    return held !== null && held.exerciseIndex === index && held.setIndex === setIndex && !isFocus ? [button, heldNotice] : button;
  };
  // Q2 (product default): the partner's rows show round by round, muted and display-only.
  const partnerEntry = pair && partner !== undefined ? session.exercises[partner] : undefined;
  const partnerRow = (setIndex: number) => {
    if (!partnerEntry || partner === undefined) return null;
    const row = partnerEntry.performed[setIndex];
    const partnerMode = loadModeOf(partnerEntry.exerciseId);
    const partnerHold = setUnit(partnerEntry.exerciseId) === 'seconds';
    const partnerEquipment = exerciseById(partnerEntry.exerciseId)?.equipment ?? (partnerMode === 'none' ? 'Bodyweight' : 'Dumbbell');
    const partnerRack = availableLoads({ loads: profileLoads }, partnerEquipment);
    const partnerPlanned = plannedLoad(profileLoads, history, partnerEntry.exerciseId, unit);
    const weight = row.weight <= 0 ? ''
      : Math.abs(row.weight - (partnerEntry.planned[setIndex]?.weight ?? -1)) < 0.001 ? partnerPlanned(row.weight) : loadValue(row.weight, unit, partnerRack);
    return (
      <div key={`partner-${partner}-${setIndex}`} className={`lg-li lg-li--partner${row.done ? ' lg-li--done' : ''}`}>
        <span className="lg-li__n">{letterOf(partner)}{setIndex + 1}</span>
        <span className="lg-li__v"><span className="lg-li__ex">{partnerEntry.name}</span> {setLine(weight, row.reps, partnerMode === 'none', partnerHold)}</span>
        {row.done ? tick() : <span className="lg-li__ghost" />}
      </div>
    );
  };
  // (S15) Past 4 rows the table shows the sets up to the one in play, then one "+N sets" row (2 or more hidden).
  // (#513, kept) A set with a held-back notice (#300) stays out of the fold, so its notice is never folded away.
  // Supersets keep every round (their rows pair up).
  const lastDone = exercise.performed.reduce((at, row, setIndex) => (row.done ? setIndex : at), -1);
  const heldHere = held !== null && held.exerciseIndex === index ? held.setIndex : -1;
  const through = Math.max(activeSet, focused, lastDone, heldHere);
  const hidden = exercise.performed.length - (through + 1);
  const collapsed = !pair && exercise.performed.length > 4 && hidden >= 2 && openList !== focusKey;
  const hiddenLines = collapsed ? exercise.performed.slice(through + 1).map((row, offset) => {
    const weight = weightText(row, through + 1 + offset);
    // An empty load reads "—", as on its row.
    return weighs ? `${weight || '—'} × ${repsText(row.reps, holdUnit)}` : repsText(row.reps, holdUnit);
  }) : [];
  const moreRow = collapsed && (
    <button type="button" key={`${exerciseKey}:more`} className="lg-li lg-li--more" aria-expanded="false"
      aria-label={`Show ${hidden} more sets`} onClick={() => setOpenList(focusKey)}>
      +{hidden} sets{hiddenLines.every((line) => line === hiddenLines[0]) ? ` · ${hiddenLines[0]} each` : ''}
    </button>
  );
  const listRows = partnerEntry && pair
    ? Array.from({ length: Math.max(exercise.performed.length, partnerEntry.performed.length) }, (_, setIndex) => {
      const own = setIndex < exercise.performed.length ? setRow(setIndex) : null;
      const theirs = setIndex < partnerEntry.performed.length ? partnerRow(setIndex) : null;
      return letter === 'A' ? [own, theirs] : [theirs, own];
    }).flat().filter(Boolean)
    : [...exercise.performed.slice(0, collapsed ? through + 1 : undefined).map((_, setIndex) => setRow(setIndex)), moreRow];

  // #300: two ramp sets before the lead's working sets, from the load set 1 shows. Not sets: never
  // logged, counted or stored. A dumbbell ramps on the rack the logger's own picker offers (Travel's
  // hotel rack on a today-only day), else plate steps. Once every one is ticked they fold to one line.
  const rampRack = equipment === 'Dumbbell' ? rampLoads : rack;
  const ramps = isRampSlot
    ? rampSets({ equipment, unit, rack: rampRack, working: burst !== null ? burst.kg : setOneKg })
    : [];
  const rampKey = (rampNumber: number) => `${exercise.exerciseId}:${rampNumber}`;
  const allRampsTicked = ramps.length > 0 && ramps.every((_, rampNumber) => warm.ramps.includes(rampKey(rampNumber)));
  const rampRows = allRampsTicked ? [(
    <div key={`${exerciseKey}:warm`} className="lg-li lg-li--warm lg-li--warm-done">
      <span className="lg-li__n"><abbr title="Warm-up">W</abbr></span>
      <span className="lg-li__v">Warm-up sets · {ramps.map((ramp) => `${loadValue(ramp.weight, unit, rampRack)} × ${ramp.reps}`).join(', ')}</span>
      <button type="button" className="lg-wcheck" aria-pressed="true" aria-label="Warm-up sets, done"
        onClick={() => updateWarm({ ramps: warm.ramps.filter((item) => !ramps.some((_, rampNumber) => item === rampKey(rampNumber))) })}>
        <Icon name="check" size={18} />
      </button>
    </div>
  )] : ramps.map((ramp, rampNumber) => {
    const ticked = warm.ramps.includes(rampKey(rampNumber));
    const load = loadValue(ramp.weight, unit, rampRack);
    return (
      <div key={`${exerciseKey}:warm-${rampNumber}`} className={ticked ? 'lg-li lg-li--warm lg-li--warm-done' : 'lg-li lg-li--warm'}>
        <span className="lg-li__n"><abbr title="Warm-up">W</abbr></span>
        <span className="lg-li__v"><span className="lg-warm-tag">Warm-up</span> <span className="lg-warm-load">{load} {unitLabel(unit)}</span> × <span className="lg-warm-reps">{ramp.reps}</span></span>
        <button type="button" className="lg-wcheck" aria-pressed={ticked}
          aria-label={`Warm-up set ${rampNumber + 1}, ${load} ${weightLabel} × ${ramp.reps}, done`}
          onClick={() => updateWarm({ ramps: ticked ? warm.ramps.filter((item) => item !== rampKey(rampNumber)) : [...warm.ramps, rampKey(rampNumber)] })}>
          <Icon name="check" size={18} />
        </button>
      </div>
    );
  });

  // ---------- (#557) The photo: edge to edge, no overlay; Back and Finish are the only controls on it ----------
  const hero = (
    <div className="lg-hero">
      {lib ? (
        <div className="lg-hero__none">
          <span className="lg-hero__bell"><PhotoFallback /></span>
          {libRow && <small>{libRow.muscle}</small>}
        </div>
      ) : (
        <button type="button" className="lg-hero__media" aria-label={`${exercise.name} how-to, hold for actions`} aria-haspopup="dialog"
          onPointerDown={() => {
            holding.current = false;
            release();
            holdTimer.current = window.setTimeout(() => { holding.current = true; setHold(true); }, 500);
          }}
          onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
          onContextMenu={(event) => event.preventDefault()}
          onClick={() => { if (holding.current) holding.current = false; else setHowTo(exercise); }}>
          <Demo exerciseId={exercise.exerciseId} name={exercise.name} eager />
        </button>
      )}
      <div className="lg-hero__bar">
        <button type="button" className="lg-pill lg-pill--icon" onClick={onMinimize} aria-label="Minimize workout">
          <Icon name="arrow_back_ios_new" size={22} />
        </button>
        <button type="button" className="lg-pill finish-btn" onClick={onFinish}>Finish</button>
      </div>
    </div>
  );

  // ---------- (#557) The strip: the last Log's Undo, a skipped exercise's Add back, or the welcome back ----------
  const rowLine = (entry: WorkoutExercise, row: PerformedSet) => row.weight > 0
    ? `${plannedLoad(profileLoads, history, entry.exerciseId, unit)(row.weight)} ${unitLabel(unit)} × ${row.reps}`
    : `${row.reps} ${setUnit(entry.exerciseId) === 'seconds' ? 'sec' : 'reps'}`;
  const undoEntry = undo ? session.exercises[undo.exerciseIndex] : undefined;
  const undoRow = undo && undoEntry ? undoEntry.performed[undo.setNumber - 1] : undefined;
  const undoLeft = undo ? undoSecondsLeft(undo, now) : null;
  const undoRounds = undo ? pairRound(session, undo.exerciseIndex, pairs) : null;
  const skippedFirst = skippedToday.find(({ entry }) => entry.performed.some((item) => !item.done));
  if (welcome && (rest <= 0 || undo)) setWelcome(false);
  const strip = undo && undoEntry && undoRow ? (
    <div className="lg-strip" role="status">
      <span className="lg-strip__ok" aria-hidden="true"><Icon name="check" size={16} /></span>
      <span className="lg-strip__text">
        {undo.exerciseDone
          ? <><b className="lg-strip__name">{undoEntry.name}</b><span className="lg-strip__tail"> done · all {undoEntry.performed.length} sets</span></>
          : undoRounds
            ? <><b className="lg-strip__name">{undoEntry.name}</b><span className="lg-strip__tail"> logged · round {undo.setNumber}/{undoRounds.rounds}</span></>
            : <><b>Set {undo.setNumber} logged</b><span className="lg-strip__tail"> · {rowLine(undoEntry, undoRow)}</span></>}
      </span>
      <button type="button" className="lg-strip__act" onClick={onUndo}
        aria-label={undoLeft === null ? (upNext ? 'Undo, until you tap Next' : 'Undo') : `Undo, ${undoLeft} s`}>
        {/* (design P1) No "until Next" caption when there is no Next (the workout's last exercise). */}
        Undo{undoLeft !== null ? <small>{undoLeft} s</small> : upNext ? <small>until Next</small> : null}
      </button>
    </div>
  ) : skippedFirst ? (
    <div className="lg-strip" role="status">
      <span className="lg-strip__text"><b className="lg-strip__name">{skippedFirst.entry.name}</b><span className="lg-strip__tail"> skipped</span></span>
      <button type="button" className="lg-strip__act" aria-label={`Add back ${skippedFirst.entry.name}`}
        onClick={() => { setJump((at) => (at && at.index > skippedFirst.entryIndex ? { ...at, index: at.index - 1 } : at)); onReturn(skippedFirst.entryIndex); }}>
        Add back
      </button>
    </div>
  ) : welcome && rest > 0 && upSet >= 0 ? (
    <div className="lg-strip" role="status">
      <span className="lg-strip__text"><b>Welcome back.</b> You are on {exercise.name}, set {upSet + 1} of {exercise.performed.length}. Rest is still running.</span>
    </div>
  ) : null;

  // ---------- (#557) The title row, and the "Exercise N of M" jump control ----------
  const titleRow = (
    <section className="lg-ex lg-title" aria-label={exercise.name}>
      <div className="lg-title__text">
        <h1 className="aw-exercise__name lg-title__name">
          <button className="aw-exercise__name-btn" onClick={() => onOpenActions(index)} aria-haspopup="dialog">
            {exercise.name}
          </button>
        </h1>
        {lib && (
          <p className="lg-ex__meta lg-lib-meta">
            {libRow && <span>{libRow.muscle}</span>}
            {libRow && <span className="lg-lib-eq">{libRow.equipment}</span>}
            <span className="lg-lib-tag">Added from library</span>
          </p>
        )}
        <div className="lg-title__sub">
          <button type="button" className="lg-jump" aria-haspopup="dialog"
            aria-label={`Exercise ${index + 1} of ${session.exercises.length}. Tap to jump to another exercise`}
            onClick={() => setSheet('jump')}>
            Exercise {index + 1} of {session.exercises.length}
            <span className="lg-jump__chev" aria-hidden="true" />
          </button>
          <span className="lg-title__target">Target <b>{shortTarget(exercise)}</b>
            {partner !== undefined ? <> · with {session.exercises[partner].name}</> : null}</span>
        </div>
      </div>
      <div className="lg-title__ctl">
        {ask && (
          <button type="button" className="flow-ask" onClick={ask.onAsk} aria-label="Ask">
            {ask.voiceBlocked ? <HelpIcon size={22} /> : <Icon name="mic" size={22} />}
          </button>
        )}
        <button type="button" className="flow-ask flow-more" onClick={() => onOpenActions(index)} aria-label="More" aria-haspopup="dialog">
          <MoreIcon size={22} />
        </button>
      </div>
    </section>
  );

  // ---------- (#557) The dock: the set you are on or about to do, the rest, and the one primary action ----------
  const setsTotal = exercise.performed.length;
  const countedTotal = progress.total - progress.skipped;
  const showRest = resting && !editing;
  /** The 30 s hand-over between the halves of a superset: Change rest is hidden, the button says what it skips. */
  const onSwitch = showRest && !exerciseDone && partner !== undefined && round !== null && session.restSeconds === PAIR_SWITCH_SECONDS;
  const leadId = leadCompoundId(session.exercises.map((entry) => entry.exerciseId));
  const shiftOf = (at: number) => (at >= 0 && rests[at] !== undefined && plannedRests[at] !== undefined ? rests[at] - plannedRests[at] : 0);
  // (design P1) The rest's reason line ("2:30 · Back Squat leads today") left the dock; Change rest still explains it.
  const dockCount = allLogged && exerciseDone ? <>Workout complete</>
    : round !== null && partner !== undefined
    ? <>Round {round.round} of {round.rounds}{exerciseDone ? <>{' '}<em>done</em></> : null}</>
    : exerciseDone ? <>Set {setsTotal} of {setsTotal}{' '}<em>done</em></>
      : restShown ? <>Set {upSet + 1} of {setsTotal}{' '}<em>next</em></>
        : <>Set {focused + 1} of {setsTotal}</>;
  const advanceFromDock = (event: MouseEvent<HTMLButtonElement>) => {
    // A second click on Log can reach the rest or Next control that just replaced it.
    if (event.detail > 1) return;
    if (restShown && !exerciseDone) {
      skipRest();
      return;
    }
    cancelRestCue();
    setJump(null);
    setWelcome(false);
    focusNext.current = 'log';
    if (upNext) onNext?.();
    else onFinish();
  };
  const timerLabel = onSwitch ? 'switch' : restOverShown ? 'rest over' : restPaused ? 'paused' : exerciseDone ? 'rest before next' : 'rest left';
  const primary = editing ? (
    <>
      {/* Q1 (product default): a logged set's edits save as typed; Save returns to the next set to log. */}
      <button type="button" className="lg-log lg-log--back" onPointerDown={(event) => event.preventDefault()}
        onClick={() => { setRefusal(null); setFocus(null); focusNext.current = 'log'; }}>
        <Icon name="check" size={20} />Save set {n}
      </button>
      <button type="button" className="lg-cancel" onPointerDown={(event) => event.preventDefault()}
        onClick={() => {
          setRefusal(null);
          // (#522 review 1) A plain restore, never an edit: no jump check, no carry, no toast.
          onCancelEdit?.(index, focused, exercise.exerciseId, from, focusLive && focus.opened ? focus.opened : []);
          setFocus(null);
          focusNext.current = 'log';
        }}>
        {activeSet >= 0 ? `Cancel · back to set ${activeSet + 1}` : 'Cancel'}
      </button>
    </>
  ) : exerciseDone ? (
    <button type="button" className={upNext ? 'lg-go' : 'lg-go lg-go--finish'} onClick={advanceFromDock}>
      <Icon name={upNext ? 'arrow_forward' : 'check'} size={20} />{upNext ? `Next: ${upNext.name}` : progress.done === 0 ? 'End workout' : 'Finish workout'}
    </button>
  ) : restShown ? (
    <button type="button" className="lg-go" onClick={advanceFromDock}>
      <Icon name="arrow_forward" size={20} />
      {restOverShown ? `Start set ${upSet + 1}` : onSwitch ? `Skip switch, start ${exercise.name}` : `Skip rest, start set ${upSet + 1}`}
    </button>
  ) : (
    <button type="button" className="lg-log" aria-label={`Log set ${n}`} disabled={noLoad || noReps}
      aria-describedby={reason}
      // Keep the keyboard's field focused through the tap, so the card does not jump first.
      onPointerDown={(event) => event.preventDefault()}
      onClick={(event) => {
        if (event.detail > 1) return;
        primeRestAudio();
        cancelRestCue();
        setRefusal(null);
        setFocus(null);
        setWelcome(false);
        focusNext.current = 'log';
        onLogSet(index, focused, exercise.exerciseId, shownPrefill ?? undefined);
      }}>
      <Icon name="check" size={20} />Log set {n}
    </button>
  );
  const dock = (
    <div className={restOverShown && !editing ? 'lg-dock lg-dock--over' : 'lg-dock'} ref={dockRef}
      // (#510) Seen as well as heard: a tap anywhere on the "rest over" dock stops the repeating cue.
      onClick={restOverShown ? cancelRestCue : undefined}>
      {/* (design P1) The exercise name is the big title above; the dock leads with the set. */}
      <div className="lg-dock__head" role="status" aria-live="polite">
        <span className="lg-dock__count">{dockCount}</span>
      </div>
      {showRest ? (
        <div className="lg-dock__timer">
          <div>
            <span className="lg-dock__clock" role="timer" aria-label={`Rest, ${rest} seconds remaining`}>{restClockLabel(rest)}</span>
            <div className="lg-dock__lab">{timerLabel}</div>
          </div>
          <div className="lg-dock__tools">
            <button type="button" className="lg-tool" aria-pressed={muted} aria-label="Mute rest cue"
              onClick={() => {
                primeRestAudio();
                if (!muted) cancelRestCue();
                setRestMuted(session.id, !muted);
                setMuted(!muted);
              }}>
              {muted ? 'Muted' : 'Mute'}
            </button>
            {!onSwitch && (
              <button type="button" className="lg-tool" aria-haspopup="dialog"
                onClick={() => { setRestDraft(shiftOf(index)); setSheet('rest'); }}>
                Change rest
              </button>
            )}
          </div>
        </div>
      ) : null}
      {exerciseDone
        ? <p className="lg-dock__why">{upNext ? <>Next: {upNext.name} · {shortTarget(upNext)}</>
          : progress.done === countedTotal ? `All ${progress.done} sets logged. Finish to see what moved.`
            : `${progress.done} ${progress.done === 1 ? 'set' : 'sets'} logged. Finish to see what moved.`}</p>
        : null}
      {!showRest && !exerciseDone && !editing && (
        <div className="lg-dock__meta">
          <span>{session.name} · <b>{progress.done} of {countedTotal}</b> sets · {clock(elapsedMs(session, now))}</span>
          <button type="button" className="lg-dock__hist" onClick={() => onOpenActions(index, 'history')}>History</button>
        </div>
      )}
      {primary}
    </div>
  );

  // (#151) The photo's hold menu: one-tap shortcuts into the same actions the sheet holds (#379, unchanged).
  type Act = [string, ReactNode, () => void];
  const acts: Act[] = [
    ['How-to', null, () => setHowTo(exercise)],
    ['History', null, () => onOpenActions(index, 'history')],
    ...(onReplace && !lib ? [['Replace', null, () => onReplace(index)] as Act] : []),
    // (#369) Hidden on the only exercise with work left: there is nothing to move it behind.
    ...(onLater && canMoveLater(session, index) ? [['Later', null, () => onLater(index)] as Act] : []),
  ];

  // ---------- (#557) The sheets: Change rest, and the jump list ----------
  const exerciseDef = exerciseById(exercise.exerciseId);
  const plannedRest = plannedRests[index] ?? 75;
  const restSheet = sheet === 'rest' && (
    <Sheet title="Change rest" onClose={() => setSheet(null)} headingId="rest-title">
      <p className="lg-sheet__rule">
        {exerciseDef
          ? restRuleText({ name: exercise.name, role: restRole(exerciseDef, exercise.exerciseId === leadId, goal), goal, sessionMinutes: session.durationMin })
          : `Today: ${restClockLabel(plannedRest)} for ${exercise.name}.`}
      </p>
      <div className="lg-opts" role="group" aria-label="Rest length">
        {[-30, 0, 30].map((shift) => (
          <button key={shift} type="button" aria-pressed={restDraft === shift} onClick={() => setRestDraft(shift)}>
            {shift === 0 ? restClockLabel(plannedRest) : `${shift > 0 ? '+' : '−'}30 s`}
            <small>{shift === 0 ? 'planned' : restClockLabel(Math.max(15, plannedRest + shift))}</small>
          </button>
        ))}
      </div>
      <p className="lg-sheet__rule">Applies to {exercise.name} only, today. Other exercises keep their own rest.
        {partner !== undefined ? ' In a superset a change applies after the pair, not to the 0:30 switch.' : ''}</p>
      <button type="button" className="lg-go" onClick={() => { onChangeRest?.(exercise.exerciseId, restDraft); setSheet(null); }}>Save rest</button>
      {restActive && (
        <button type="button" className="lg-sheet__pause" onClick={onToggleRestPause}>{restPaused ? 'Resume rest' : 'Pause rest'}</button>
      )}
    </Sheet>
  );
  const jumpSheet = sheet === 'jump' && (
    <Sheet title="Jump to exercise" onClose={() => setSheet(null)} headingId="jump-title">
      <div className="lg-jumplist">
        {session.exercises.map((entry, entryIndex) => {
          const here = entryIndex === index;
          const left = entry.performed.filter((item) => !item.done).length;
          const state = entry.skipped && left > 0 ? 'skipped' : left === 0 ? 'done' : here ? 'you are here' : '';
          return (
            <div className="lg-jumplist__row" key={`${entry.exerciseId}-${entryIndex}`}>
              <button type="button" className="lg-jumplist__main" disabled={Boolean(entry.skipped)}
                aria-label={entry.skipped ? `${entry.name}, skipped` : `Jump to ${entry.name}`}
                aria-current={here ? 'true' : undefined}
                onClick={() => {
                  setJump(entryIndex === pendingIndex ? null : { sessionId: session.id, index: entryIndex });
                  onNext?.();
                  setSheet(null);
                }}>
                <b>{entryIndex + 1}. {entry.name}</b>
                <small>{[shortTarget(entry), state].filter(Boolean).join(' · ')}</small>
              </button>
              {entry.skipped && left > 0 && (
                <button type="button" className="lg-tool" aria-label={`Add back ${entry.name}`}
                  onClick={() => {
                    setJump((at) => (at && at.index > entryIndex ? { ...at, index: at.index - 1 } : at));
                    onReturn(entryIndex);
                    setSheet(null);
                  }}>
                  Add back
                </button>
              )}
              {here && !entry.skipped && <span className="lg-chip lg-chip--dark">Now</span>}
            </div>
          );
        })}
      </div>
      <p className="lg-sheet__rule">Tap one to go there. Your sets stay saved. A skipped exercise shows Add back.</p>
    </Sheet>
  );

  return (
    <div className="screen flow-screen lg-photo">
      {hero}
      {howTo && <HowTo exerciseId={howTo.exerciseId} name={howTo.name} onClose={() => setHowTo(null)} />}
      {hold && (
        <Sheet title={exercise.name} onClose={closeHold} headingId="hold-title">
          <div className="sheet-menu">
            {acts.map(([label, , run]) => (
              <button key={label} type="button" className="context-row sheet-menu__row" onClick={() => { closeHold(); run(); }}>
                {label}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {restSheet}
      {jumpSheet}

      <div className="flow-body lg-body">
        {strip}

        {showsGeneralWarmUp(session) && (
          <section className={warm.general ? 'lg-warm lg-warm--done' : 'lg-warm'} aria-label="Warm-up">
            <div className="lg-warm__text">
              <h2 className="lg-warm__title">Warm-up · {warmMinutes} min{warm.general ? <span> · done</span> : null}</h2>
              {!warm.general && <p className="lg-warm__note">{GENERAL_WARM_UP_TEXT}</p>}
            </div>
            {!warm.general && (
              <button type="button" className="lg-warm__timer"
                aria-label={warmLeft === null ? `Start ${warmMinutes}-minute warm-up timer` : 'Stop warm-up timer'}
                onClick={() => updateWarm({ timerStartedAt: warmLeft === null ? Date.now() : null })}>
                <Icon name="timer" size={16} />
                {warmLeft === null ? `${warmMinutes}:00` : restClock(warmLeft)}
              </button>
            )}
            <button type="button" className="lg-wcheck" aria-pressed={warm.general}
              aria-label={`Warm-up, ${warmMinutes} min easy cardio, done`}
              onClick={() => updateWarm({ general: !warm.general, timerStartedAt: null })}>
              <Icon name="check" size={20} />
            </button>
          </section>
        )}

        {titleRow}

        {coach && !exerciseDone && <p className="lg-coach">{coach}</p>}
        {/* (#372) Its own line under any coach text, so a heads-up is never hidden; wraps to at most 3 lines. */}
        {noteLast && !exerciseDone && <p className="lg-coach lg-coach--note">Last time: {noteLast}</p>}

        {restShown && !exerciseDone && calloutLine}
        {!restShown && !exerciseDone ? card : editing ? card : null}

        <section className="lg-list" aria-label={pair ? 'Superset sets' : `Sets for ${exercise.name}`}>
          {rampRows.length > 0 && !allRampsTicked && <p className="lg-list__label">Warm-up sets</p>}
          {rampRows}
          {pair && <p className="lg-list__label">Round by round</p>}
          {listRows}
        </section>

        <div className="sr-only" role="status" aria-live="polite">
          {restOver ? 'Rest over' : ''}
        </div>
      </div>
      {dock}
    </div>
  );
}
