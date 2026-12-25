import { useState } from 'react';
import { goalLine } from '../lib/goalLine';
import type { KeyboardEvent, MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { INSTALL_NOTE } from '../lib/install';
import type { ReactNode } from 'react';
import type { Profile, Unit, WeekPlan, WorkoutRecord } from '../types';
import { lastPerformance } from '../lib/plan';
import { weekCard } from '../lib/weeklyStreak';
import { doneToday, partialToday } from '../lib/todayDone';
import WeeklyStreakCards from '../components/WeeklyStreakCards';
import { rowKind } from '../lib/openWorkout';
import { sessionProgress } from '../lib/session';
import type { LastPerformance } from '../lib/plan';
import { toDisplay, unitLabel, unitOf } from '../lib/units';
import { exerciseMeta, lastSummary, lastSessionLine, loadLabel, setText, targetSummary } from '../data/flagship';
import type { Program, ProgramExercise } from '../data/flagship';
import type { AdaptedWorkout, EquipmentChoice } from '../lib/adapt';
import { setupFor, todayGlance } from '../lib/adapt';
import type { TodayDiff, TodayOnly } from '../lib/todayOnly';
import { plannedLoad, targetCoachLine } from '../lib/liveProgression';
import { leadCompoundId } from '../lib/progression';
import Demo from '../components/ui/Demo';
import HowTo from '../components/ui/HowTo';
import FeasibilityNote, { DescribedNote } from '../components/ui/FeasibilityNote';
import { missingFamilies } from '../lib/feasibility';
import type { ProfileChange } from '../lib/preferences';
import type { DayStatus } from '../lib/todayTalk';
import { listAreas } from '../lib/recovery';
import type { FresherDay } from '../lib/recovery';
import type { SwitchOption } from '../lib/switchDay';
import Icon from '../components/ui/Icon';
import { NoticeCard } from '../components/ui/Notices';
import TodayOnlyBar from '../components/ui/TodayOnlyBar';
import { todayCard } from '../lib/notices';

interface Props {
  profile: Profile;
  program: Program;
  adapted: AdaptedWorkout;
  equipment: EquipmentChoice;
  adjusted: boolean;
  history: WorkoutRecord[];
  now: Date;
  /** (#518) This week's rotation (Plan's week strip): Today's planned days are an even pick of its training days. */
  week?: WeekPlan | null;
  /** (#518) The plan's day names in order from the day up next, for the This week card's planned line. */
  nextNames?: string[];
  /**
   * (#430, ruling 4a) A workout is open. Today still shows the plan (hero, list, composer, dock); this only
   * keeps the backup and install notes away, since a backup taken now would miss the open sets.
   */
  workoutOpen?: boolean;
  /** (#519) The Sunday weekly review card, above the This week card; App decides when it shows. */
  weeklyReview?: ReactNode;
  /** (#520) The Weekly check-in card, under the This week cards; App decides when it shows. */
  bodyCheckIn?: ReactNode;
  /** (Nutrition P1) The Nutrition card or its one-time offer: after the check-in, before the top-set chart. */
  nutritionCard?: ReactNode;
  /** (#430) Sets logged in the open workout. (design P1) Unused since the Session card went; App still passes it. */
  logged?: number;
  /** (#430) The slight resume row, or the one-time expiry note, under the greeting. */
  openRow?: ReactNode;
  /**
   * (#486) The open workout itself, so the hero chip and dock action agree with the resume row above
   * them (same `rowKind` the row reads) instead of reading "Ready"/"Preview" while a session is open.
   */
  current?: WorkoutRecord | null;
  /** Opens today's preview sheet (the "Train more today" action, #512). */
  onPreview: () => void;
  /** (batch1-1) Starts today's workout in one tap: the dock's "Start workout". */
  onStart: () => void;
  /** (#hero-tap) Resumes the open workout; the hero tap runs this instead of Preview while one is open. */
  onResume?: () => void;
  onAdjust: () => void;
  onWhy: () => void;
  onRestore: () => void;
  onOpenSettings: () => void;
  /** (#292) The name opens the Start over sheet directly (the honest log out); the avatar still opens Settings. */
  onStartOver?: () => void;
  onOpenExercise: (exerciseId: string, exerciseIndex: number) => void;
  /** "Day 2 of 3" when the program has more than one day. */
  slotLabel?: string;
  /** Explicit skip of the slot on offer. Absent means the plan has no sequence. */
  onSkipSlot?: () => void;
  /** Previews a feasibility alternative (allow an excluded exercise) before anything is saved. */
  onReviewChange?: (change: ProfileChange) => void;
  /** (#148) Opens the duration sheet. Absent in contexts that cannot change today's length. */
  onOpenLength?: () => void;
  /** (#149) Opens the gym sheet. */
  onOpenGym?: () => void;
  /** (#150) Opens the Switch sheet. */
  onOpenSwitch?: () => void;
  /** (#149) On a day nothing fits, another day in the split that does, in one sentence. */
  alternativeDay?: string;
  /** (#193) "Tell me about today", shown above the workout card; (#430) open workout or not. */
  composer?: ReactNode;
  /** (#193) The composer is open or previewing: its button is the screen's one primary, so the dock steps aside. */
  composing?: boolean;
  /** (#193) False while a described session runs: it has no planned work to restore into. */
  canRestore?: boolean;
  /**
   * (#219) A described day's status and reasons, the composer preview's own; absent on a planned day.
   * (#220) While a described session runs, the session's own; absent once its day has passed.
   */
  described?: DayStatus | null;
  /** (#298) Today's change against the saved setup; null when today is the usual day or a session runs. */
  todayBar?: TodayOnly | null;
  /** (#298) The saved setup's name: the gear pill shows it unless today's gear differs (#325). */
  usualGear?: string;
  /** (#325) Today's gear or length differs from the saved setup: that pill shows today's value with a dot. */
  todayDiff?: TodayDiff | null;
  /** (#298) Undo today's change: the same path as Restore original. */
  onUndo?: () => void;
  /** (#225) The backup reminder line (`backupReminder`), or null when no backup is due. */
  backup?: string | null;
  /** (#225) Back up now: the same action as Settings. */
  onBackup?: () => void;
  /** (#307) Show the install note (`showInstallNote`). */
  install?: boolean;
  /** (#307) Show me how: open the Install on this phone sheet. */
  onInstall?: () => void;
  /** (#307) ×: hide the note for 7 days; after two it lives only in Settings. */
  onDismissInstall?: () => void;
  /** (S10, #517) The Allow reminders card, when the ask policy says ask; shown in Today's one card slot. */
  reminders?: ReactNode;
  /** (#295) A passing Heads-up message raised by App, shown in Today's one card slot. */
  message?: string | null;
  onDismissMessage?: () => void;
  /** (#134) The day up next repeats muscles trained in the last 48 h: a fresher day to switch to. */
  fresher?: FresherDay | null;
  /** (#134) Switch to the fresher day: the Switch sheet's own pick. */
  onPickFresher?: (option: SwitchOption) => void;
  /** (#134) Keep the day up next; the offer is dismissed for today. */
  onKeepNext?: () => void;
}

function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Good morning,';
  if (hour < 18) return 'Good afternoon,';
  return 'Good evening,';
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'A';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function coachInsight(
  last: LastPerformance | null,
  first: ProgramExercise,
  unit: Unit,
  line: string | null,
  format: (kg: number) => string,
): string {
  // Built from the same prescription as the target, so it cannot contradict it.
  if (line) return line;
  if (!last) {
    return first.holdSeconds
      ? `First session on the ${first.name.toLowerCase()}. Hold it only as long as the set still looks strong.`
      : `First session on the ${first.name.toLowerCase()}. Start light enough that every rep looks the same.`;
  }
  const reps = setText(first.exerciseId, last.reps);
  // The load is what was actually logged, never the prescribed one.
  const load =
    last.weight > 0
      ? ` at ${format(last.weight)} ${unitLabel(unit)}${first.load === 'each' ? ' each' : ''}`
      : '';
  const target = first.targetReps?.[0];
  if (target !== undefined && target > Math.min(...last.reps)) {
    return `You finished ${reps} last time${load}. Aim for one more rep at the same load.`;
  }
  return `You finished ${reps} last time${load}. Repeat that, and stop the set when form goes.`;
}

/** Today v7 hero photo (owner-supplied), the same on every day. */
const HERO_PHOTO = '/hero/today.webp';

/** Top completed load per session for one exercise, oldest first, at most `limit` sessions. */
function topLoads(history: WorkoutRecord[], exerciseId: string, limit = 8): number[] {
  const loads: number[] = [];
  for (const workout of history) {
    const entry = workout.exercises.find((exercise) => exercise.exerciseId === exerciseId);
    const done = entry?.performed.filter((set) => set.done) ?? [];
    if (done.length === 0) continue;
    loads.push(Math.max(...done.map((set) => set.weight)));
    if (loads.length === limit) break;
  }
  return loads.reverse();
}

/** (design P1) "5 sets of 6" (plus its load) when every set asks the same reps, else the usual target line. */
function todayTarget(exercise: ProgramExercise, unit: Unit, format?: (kg: number) => string): string {
  const reps = exercise.holdSeconds ? [] : exercise.targetReps?.slice(0, exercise.sets) ?? [];
  if (exercise.sets < 2 || reps.length !== exercise.sets || reps.some((rep) => rep !== reps[0])) {
    return targetSummary(exercise, exercise.sets, unit, format);
  }
  const load = exercise.weight > 0 ? ` at ${loadLabel(exercise, unit, format)}` : '';
  return `${exercise.sets} sets of ${reps[0]}${load}`;
}

function oneDecimal(value: number): string {
  return String(Math.round(value * 10) / 10);
}

const stop = (event: MouseEvent) => event.stopPropagation();

/**
 * (#379) A workout row's photo: a tap opens the how-to player instead of the row's sheet. The player is
 * portalled out of the row's button, and its clicks stop at the portal so they never reach the row.
 */
function RowPhoto({ exerciseId, name }: { exerciseId: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <span className="tap-contents" onClick={(event) => { stop(event); setOpen(true); }}>
        <Demo exerciseId={exerciseId} name={name} className="workout-row__photo" />
      </span>
      {open && createPortal(
        <span className="tap-contents" onClick={stop}>
          <HowTo exerciseId={exerciseId} name={name} onClose={() => setOpen(false)} />
        </span>,
        document.querySelector('.native-app') ?? document.body,
      )}
    </>
  );
}

export default function TodayScreen({
  profile,
  program,
  adapted: proposedWorkout,
  equipment,
  adjusted,
  history,
  now,
  week: weekPlan = null,
  weeklyReview,
  bodyCheckIn,
  nutritionCard,
  nextNames,
  workoutOpen = false,
  openRow,
  current = null,
  onPreview,
  onStart,
  onResume,
  onAdjust,
  onWhy,
  onRestore,
  onOpenSettings,
  onStartOver,
  onOpenExercise,
  slotLabel,
  onSkipSlot,
  onReviewChange,
  onOpenLength,
  onOpenGym,
  onOpenSwitch,
  alternativeDay,
  composer,
  canRestore = true,
  composing = false,
  todayBar,
  usualGear,
  todayDiff,
  onUndo,
  described,
  backup,
  onBackup,
  install = false,
  onInstall,
  onDismissInstall,
  reminders,
  message = null,
  onDismissMessage,
  fresher,
  onPickFresher,
  onKeepNext,
}: Props) {
  // (#430, ruling 4a) Today is the plan's day, open workout or not; the resume row carries the workout.
  const adapted = proposedWorkout;
  const unit = unitOf(profile);
  const name = profile.name?.trim() || 'Athlete';
  // (#518) The This week and Recent weeks cards: one pure model, Monday-start local weeks.
  const weekModel = weekCard({ history, now, daysPerWeek: profile.daysPerWeek, week: weekPlan, nextNames });
  const setup = setupFor(equipment, profile);
  // Equipment or exclusions can leave far less work than the requested time.
  const { minutes, approx } = todayGlance(proposedWorkout, null, false, profile.goal, profile);
  // A day with nothing to do has no duration to promise.
  const timed = adapted.exercises.length > 0;
  const first = adapted.exercises[0];
  const last = first ? lastPerformance(history, first.exerciseId) : null;
  // Every day states its feasibility (story contract). The detail and alternatives stay in FeasibilityNote.
  const feasibility = program.feasibility;
  // (#486) An open session wins over both the described and the feasibility chip: the row above already
  // reads this workout's own `rowKind`, so the hero chip reads the same function, never "Ready".
  const openProgress = current ? sessionProgress(current) : null;
  const openKind = current ? rowKind(current, now.getTime()) : null;
  // (#512, D3) Today's workout is finished and none is open: the chip says so and names what is next.
  // (#512, D3) Done today: a Done chip and no dock. A described day built since ("Plan today with me",
  // Switch's "train something else", Ask) is extra work the person asked for, so its dock comes back.
  const done = described ? null : doneToday({ history, now, daysPerWeek: profile.daysPerWeek, week: weekPlan, nextName: program.name, open: Boolean(current || workoutOpen) });
  // A described day reads as its preview did (#219): Limited only for a gap it names.
  const status: { tone: 'ready' | 'limited' | 'none' | 'progress' | 'done'; label: string; icon: string } =
    done
      ? { tone: 'done', label: done.label, icon: 'check' }
      : openProgress && openKind
      ? {
          tone: 'progress',
          label: `${openKind === 'paused' ? 'Paused' : openKind === 'in-progress' ? 'In progress' : 'Open'} · ${openProgress.done} of ${openProgress.total}`,
          icon: 'timer',
        }
      : described
        ? described.status === 'none' ? { tone: 'none', label: 'Not enough equipment', icon: 'remove' }
          : described.status === 'limited' ? { tone: 'limited', label: 'Limited', icon: 'info' }
          : { tone: 'ready', label: 'Ready', icon: 'check' }
        : adapted.exercises.length === 0 || feasibility?.status === 'infeasible'
          ? { tone: 'none', label: 'Not enough equipment', icon: 'remove' }
          : feasibility?.status === 'limited'
            ? {
                tone: 'limited',
                label:
                  feasibility.selectedCount < feasibility.targetCount
                    ? `Limited · ${feasibility.selectedCount} of ${feasibility.targetCount}`
                    : 'Limited',
                icon: 'info',
              }
            : { tone: 'ready', label: 'Ready', icon: 'check' };
  const chip = status;
  // (batch1-1) The dock always shows exactly one primary button: Resume workout (one is open), Train more
  // today (today done or partly done; opens the preview sheet), else Start workout (starts today's day).
  const trainMore = Boolean(done) || partialToday(history, now);
  const dockAction = current && onResume ? onResume : trainMore ? onPreview : onStart;
  const dockLabel = current ? 'Resume workout' : trainMore ? 'Train more today' : 'Start workout';
  // The hero tap runs the same action as the dock.
  const heroTap = current || adapted.exercises.length > 0 ? dockAction : undefined;
  const heroName = program.name;
  const heroSlot = slotLabel;
  const leadId = leadCompoundId(adapted.exercises.map((exercise) => exercise.exerciseId));
  const leadName = adapted.exercises.find((exercise) => exercise.exerciseId === leadId)?.name;
  const tipText = first
    ? coachInsight(last, first, unit, targetCoachLine(first.exerciseId, profile, history, unit, first.exerciseId === leadId, adapted.setup), plannedLoad(profile.loads, history, first.exerciseId, unit))
    : '';
  // (design P1) Once today is done, the tip is about the next session, not "Today".
  const coachTip = done ? tipText.replace('Today:', 'Next time:') : tipText;
  const loads = leadId ? topLoads(history, leadId).map((kg) => toDisplay(kg, unit)) : [];

  // (#295) At most one Heads-up card, never mid-session: install, then backup, then the rest.
  const card = todayCard({
    reminders: Boolean(reminders && !workoutOpen),
    install: Boolean(install && onInstall && onDismissInstall && !workoutOpen),
    backup: Boolean(backup && onBackup && !workoutOpen),
    message: Boolean(message),
    limited: !described && !adjusted && program.feasibility?.status === 'limited',
    fresher: Boolean(fresher && onPickFresher && onKeepNext && !workoutOpen),
  });

  return (
    <div className="screen flow-screen">
      <div className="today">
        <header className="today__greeting">
          <div>
            <p className="today__hello">{greeting(now)}</p>
            <h1 className="today__name">
              {/* (#292) The name opens the Start over sheet (backup first, two taps to erase); the avatar opens Settings. */}
              <button type="button" className="today__name-btn" onClick={onStartOver ?? onOpenSettings} aria-label={onStartOver ? `${name}: start over on this device` : undefined}>
                {name}.
              </button>
            </h1>
            {/* (S8) The goal stays in front of the lifter; same line as the Coach tab. */}
            <p className="today__goal">{goalLine(profile.goal, history, now)}</p>
          </div>
          <button className="avatar-btn" onClick={onOpenSettings} aria-label="Open profile and settings">
            {initials(name)}
          </button>
        </header>

        {openRow}

        {onOpenLength && (
          <div className="t7-controls">
            <button
              type="button"
              className="t7-pill"
              onClick={onOpenLength}
              aria-label={
                todayDiff?.lengthDiffers
                  ? `Workout length, usually ${profile.sessionMinutes ?? 35} minutes, today ${adapted.minutes} minutes`
                  : `Workout length, ${adapted.minutes} minutes`
              }
            >
              <Icon name="schedule" size={16} />
              <span className="t7-pill__l">{adapted.minutes} min</span>
              {todayDiff?.lengthDiffers && <span className="t7-pill__dot" aria-hidden="true" />}
              <Icon name="expand_more" size={18} />
            </button>
            {onOpenGym && (
              <button
                type="button"
                className="t7-pill t7-pill--gym"
                onClick={onOpenGym}
                aria-label={todayDiff?.gearDiffers ? `Equipment, usually ${usualGear ?? setup.short}, today ${setup.chip}` : `Equipment today, ${setup.chip}`}
              >
                <Icon name="fitness_center" size={16} />
                <span className="t7-pill__l">{todayDiff?.gearDiffers ? setup.short : (usualGear ?? setup.short)}</span>
                {todayDiff?.gearDiffers && <span className="t7-pill__dot" aria-hidden="true" />}
                <Icon name="expand_more" size={18} />
              </button>
            )}
            {onOpenSwitch && (
              <button type="button" className="t7-pill" onClick={onOpenSwitch} aria-label="Switch workout">
                <Icon name="arrow_forward" size={16} />
                <span className="t7-pill__l">Switch</span>
              </button>
            )}
          </div>
        )}

        <section
          className={heroTap ? 't7-hero t7-hero--tap' : 't7-hero'}
          aria-label={timed ? `${heroName}, ${minutes} minutes` : heroName}
          {...(heroTap
            ? {
                role: 'button',
                tabIndex: 0,
                onClick: heroTap,
                onKeyDown: (event: KeyboardEvent) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    heroTap();
                  }
                },
              }
            : {})}
        >
          <img className="t7-hero__photo" src={HERO_PHOTO} alt="" />
          <span className="t7-hero__top">
            <span className="t7-hero__eyebrow">{done ? 'Today' : 'Your next workout'}</span>
          </span>
          {/* (design P1) The hero says the day plainly; once it is done, what was logged and what is next. */}
          <h2 className="t7-hero__title">
            {done
              ? `${done.name} done`
              : adapted.exercises.length === 0
                ? `Nothing in ${program.name} fits today`
                : program.name}
          </h2>
          {done ? <span className="t7-hero__meta">{done.line}</span> : <span className="t7-hero__meta">
            {timed && (
              <>
                <Icon name="timer" size={16} />
                {approx ? '≈' : ''}
                {minutes} min <span aria-hidden="true">·</span>{' '}
              </>
            )}
            {setup.short}
            {heroSlot && (
              <>
                {' '}
                <span aria-hidden="true">·</span> {heroSlot}
              </>
            )}
          </span>}
          {/* (design P1) "Ready" goes (Start workout says it) and Done moved into the hero text; Limited, Open and the rest stay. */}
          {chip.tone !== 'ready' && chip.tone !== 'done' && (
            <span className={`t7-state t7-state--${chip.tone}`}>
              <Icon name={chip.icon} size={16} />
              {chip.label}
            </span>
          )}
        </section>

        {/* (design P1) The backup card sits under the workout list, so a quiet one-line cue keeps the warning on the first screen. */}
        {card === 'backup' && onBackup && (
          <p className="backup-cue">
            <Icon name="info" size={16} />
            <span>{backup}</span>
            <button type="button" className="backup-cue__btn" onClick={onBackup}>Back up</button>
          </p>
        )}

        {/* (#298) Today differs from the saved setup: say what, and undo it in one tap. */}
        <TodayOnlyBar bar={todayBar} onUndo={canRestore ? onUndo : undefined} />

        {/* A described day names its gaps, open or not (#219); otherwise the status describes the saved setup. */}
        {described && <DescribedNote day={described} />}
        {!described && !adjusted && (program.feasibility?.status !== 'limited' || card === 'limited') && (
          <FeasibilityNote feasibility={program.feasibility} profile={profile} onOpenSettings={onOpenSettings} onReviewChange={onReviewChange} />
        )}

        {/* (#256) The planner entry comes straight after the hero, ahead of the backup note, so it stays above the dock. */}
        {composer}
        {/* (#225) Not mid-session: a backup taken now would miss the open session. */}
        {/* (#295) One Heads-up card at a time on Today: install, then backup, then the rest. */}
        {card === 'reminders' && reminders}
        {card === 'install' && onInstall && (
          <NoticeCard
            kind="headsUp"
            className="install-note"
            title={INSTALL_NOTE}
            onDismiss={onDismissInstall}
            dismissLabel="Dismiss for 7 days"
            actions={<button className="notice-card__fix" onClick={onInstall}>Show me how</button>}
          />
        )}
        {card === 'message' && message && (
          <NoticeCard kind="headsUp" title={message} onDismiss={onDismissMessage} />
        )}


        {/* (#134) After the composer: "Plan today with me" stays above the fold (#236). */}
        {card === 'fresher' && fresher && onPickFresher && onKeepNext && (
          <div className="feasibility" role="note">
            <p className="feasibility__line">{listAreas(fresher.areas)} trained {fresher.when}. {fresher.option.name} is fresher.</p>
            <p className="feasibility__reason">Switching skips {listAreas(fresher.option.skips)}.</p>
            <div className="feasibility__alts">
              <button className="feasibility__alt" onClick={() => onPickFresher(fresher.option)}>Switch to {fresher.option.name}</button>
              <button className="feasibility__alt feasibility__alt--text" onClick={onKeepNext}>Keep {fresher.nextName}</button>
            </div>
          </div>
        )}

        <section className="t7-card t7-workout" aria-label="The workout">
          <div className="list-head">
            <h2>{done ? `Next: ${program.name}` : 'The workout'}</h2>
            <span>
              {timed && `${approx ? '≈' : ''}${minutes} min · `}
              {adapted.totalSets} {adapted.totalSets === 1 ? 'set' : 'sets'}
            </span>
          </div>

          <div className="workout-list">
            {adapted.exercises.length === 0 && !adjusted && program.feasibility?.status === 'infeasible' && (
              <div className="empty-state">
                <p>Your equipment can’t cover {missingFamilies(program.feasibility)} yet. Add gear to fill this day.</p>
                <button className="text-action text-action--lime" onClick={onOpenSettings}>Edit equipment</button>
              </div>
            )}
            {adapted.exercises.length === 0 && (adjusted || program.feasibility?.status !== 'infeasible') && (
              <p className="empty-state">
                No movement in this program can be done with {setup.chip.toLowerCase()}. Choose
                another setup in Adjust today.
              </p>
            )}

            {adapted.exercises.map((exercise, index) => (
              <button
                className="workout-row"
                key={`${exercise.exerciseId}-${index}`}
                onClick={() => onOpenExercise(exercise.exerciseId, index)}
              >
                <span className="workout-row__main">
                  <RowPhoto exerciseId={exercise.exerciseId} name={exercise.name} />
                  <span className="workout-row__text">
                    <span className="workout-row__name">{exercise.name}</span>
                    <span className="workout-row__meta">
                      {exerciseMeta(exercise, exercise.sets, true, unit, plannedLoad(profile.loads, history, exercise.exerciseId, unit))}
                    </span>
                  </span>
                  <span className="workout-row__chev">
                    <Icon name="chevron_right" size={20} />
                  </span>
                </span>

                {index === 0 && (
                  <span className="compare-block">
                    <span className="compare-line">
                      <span className="compare-line__label">Last session</span>
                      <span className="compare-line__value">
                        {last && first ? lastSessionLine(lastSummary(first, last.sets, unit, plannedLoad(profile.loads, history, first.exerciseId, unit))) : 'None yet'}
                      </span>
                    </span>
                    <span className="compare-line">
                      <span className="compare-line__label">Today’s target</span>
                      <span className="compare-line__value compare-line__value--target">
                        {todayTarget(exercise, unit, plannedLoad(profile.loads, history, exercise.exerciseId, unit))}
                      </span>
                    </span>
                  </span>
                )}
              </button>
            ))}

            {adapted.skipped.map((item) => {
              const source = program.exercises.find((exercise) => exercise.exerciseId === item.exerciseId);
              return (
                <div className="workout-row workout-row--skipped" key={`skipped-${item.exerciseId}`}>
                  <span className="workout-row__main">
                    <span className="workout-row__photo" aria-hidden="true">
                      <Icon name={item.reason === 'time' ? 'timer_off' : 'info'} size={22} />
                    </span>
                    <span className="workout-row__text">
                      <span className="workout-row__name">
                        {item.name}
                        <span className="skipped-badge">
                          {item.reason === 'time'
                            ? 'Skipped today'
                            : item.reason === 'excluded'
                              ? 'Excluded'
                              : 'No equipment'}
                        </span>
                      </span>
                      <span className="workout-row__meta">
                        {source ? exerciseMeta(source, source.sets, true, unit, plannedLoad(profile.loads, history, source.exerciseId, unit)) : `${item.sets} sets`}
                      </span>
                    </span>
                    <span className="workout-row__chev" aria-hidden="true" />
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {card === 'backup' && onBackup && (
          <NoticeCard
            kind="headsUp"
            className="backup-note"
            title={backup}
            actions={<button className="notice-card__fix" onClick={onBackup}>Back up now</button>}
          />
        )}

        <section className="coach-card t7-card" aria-label={adjusted ? 'Coach note' : 'Coach insight'}>
          <div className="coach-card__head">
            <span className="t7-chip" aria-hidden="true"><Icon name="chat_bubble" size={12} />Coach</span>
            <div>
              <p className="coach-card__label">{adjusted ? 'Coach note' : 'Coach insight'}</p>
              <p className="coach-card__text">
                {adjusted
                  ? adapted.note
                  : first
                      ? coachTip
                      : 'Pick a workout you can keep. The program follows from that.'}
              </p>
              {adapted.exercises.length === 0 && alternativeDay && <p className="coach-card__text">{alternativeDay}</p>}
            </div>
          </div>
          <div className="coach-card__actions">
            {adjusted && canRestore && (
              <button className="text-action text-action--lime" onClick={onRestore}>
                <Icon name="undo" size={16} />
                Restore original
              </button>
            )}
            <button className="text-action" onClick={onWhy} disabled={!first}>
              <Icon name="info" size={16} />
              Why this target
            </button>
            {onSkipSlot && !done && (
              <button className="text-action" onClick={onSkipSlot}>
                <Icon name="arrow_forward" size={16} />
                Skip this session
              </button>
            )}
          </div>
        </section>

        {weeklyReview}

        <WeeklyStreakCards model={weekModel} />

        {bodyCheckIn}

        {!composing && nutritionCard}

        {leadId && leadName && (
          <section className="t7-card t7-lift" aria-label={`${leadName} top set`}>
            <div className="t7-head">
              <span className="t7-head__l"><span className="t7-ico"><Icon name="monitoring" size={18} /></span><h2>{leadName}</h2></span>
              <span className="t7-head__r t7-head__r--small">Top set</span>
            </div>
            <svg className="t7-chart" viewBox="0 0 280 90" preserveAspectRatio="none" aria-hidden="true">
              {loads.length > 1 ? (
                <polyline
                  fill="none"
                  stroke="var(--chart-line)"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  points={loads
                    .map((value, index) => {
                      const lo = Math.min(...loads);
                      const hi = Math.max(...loads);
                      const y = hi === lo ? 45 : 80 - ((value - lo) / (hi - lo)) * 70;
                      return `${10 + (index * 260) / (loads.length - 1)},${y}`;
                    })
                    .join(' ')}
                />
              ) : (
                <line x1="10" y1="60" x2="270" y2="60" stroke="var(--chart-empty)" strokeWidth="4" strokeDasharray="2 10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
              )}
            </svg>
            <div className="t7-lift__foot">
              <b>{loads.length ? oneDecimal(loads[loads.length - 1]) : '—'}{loads.length > 0 && <small>{unitLabel(unit)}</small>}</b>
              <p>{loads.length ? `From your logged sets, last ${loads.length} ${loads.length === 1 ? 'session' : 'sessions'}.` : 'Log your first set to start this chart. No estimates.'}</p>
            </div>
          </section>
        )}
      </div>

      {/* (batch1-1, replacing #512's "the dock steps aside"): one primary button, always: Start workout,
          Resume workout or Train more today. It hides only while the planner composer is open (#256). */}
      <div className="flow-dock" hidden={composing}>
        {!current && !done && (
          <button className="text-action" onClick={onAdjust}>
            <Icon name="tune" size={16} />
            Short on time or gear?
          </button>
        )}
        <button className="pill-primary" onClick={dockAction} disabled={!current && adapted.exercises.length === 0}>
          {dockLabel}
          <Icon name="arrow_forward" size={20} />
        </button>
      </div>
    </div>
  );
}
