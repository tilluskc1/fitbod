import { useMemo, useState } from 'react';
import { EQUIPMENT_OPTIONS, EXERCISES, SUPPORT_OPTIONS, exerciseById } from '../data/exercises';
import { isGymKit, type DayGlance } from '../lib/adapt';
import type { Program, ProgramExercise } from '../data/flagship';
import { canPerform, capabilitiesFor } from '../lib/capabilities';
import { catalogRowMeta } from '../lib/liveProgression';
import { describedChip, feasibilityChip, plainFocus, usualLine } from '../lib/planPage';
import { daysSinceTrained, exerciseReasonTag } from '../lib/muscleStatus';
import { idleState, sessionProgress } from '../lib/session';
import { sessionPairs } from '../lib/supersets';
import { dayKey } from '../lib/plan';
import type { MuscleGroup, Profile, Unit, WeekPlan, WorkoutRecord } from '../types';
import Demo from '../components/ui/Demo';
import TodayOnlyBar from '../components/ui/TodayOnlyBar';
import WeekStrip, { DAY_TYPE_WORD, WEEKDAY_SHORT } from '../components/WeekStrip';
import { sequenceLabels, trainedLabels } from '../lib/sequenceLabels';
import { doneTodayName } from '../lib/todayDone';
import { plannedWeekdays } from '../lib/weeklyStreak';
import type { DayStatus } from '../lib/todayTalk';
import type { TodayOnly } from '../lib/todayOnly';
import type { UpcomingDay } from '../lib/switchDay';
import { ChevronIcon, CloseIcon } from '../components/ui/Icons';
import { LIBRARY_ROWS } from '../data/libraryFiles';
import './supersets.css';
import './split.css';

interface Props {
  profile: Profile;
  /** The rest of the week after the day up next, in order. */
  upcoming?: UpcomingDay[];
  /** Muscles the day up next trains. */
  focus?: MuscleGroup[];
  /** The slot the sequence is up to: the day this week actually runs. */
  program: Program;
  /** That day as View session shows it: the running session, else today's adjusted day (#189). */
  today: DayGlance;
  /** (#297) Today's exercises as View session lists them: core is named only when one trains it. */
  todayIds?: string[];
  history: WorkoutRecord[];
  unit: Unit;
  /** Settings > Training: the header's Edit and the Equipment tab's Edit. */
  onOpenSettings: () => void;
  onViewDay: (dayIndex: number) => void;
  onOpenLibrary: () => void;
  /** (#431) The Exercises screen: browse and search the built-ins and the library. */
  onOpenExercises: () => void;
  /** (#219) Today's described day: its own status and reasons, as Today shows them. */
  described?: DayStatus | null;
  /** (#297) The #298 today-only bar, on Today's row only. */
  todayBar?: TodayOnly | null;
  onUndo?: () => void;
  /** (#297) A running session: Today's row shows its progress and Resume (#260). */
  current?: WorkoutRecord | null;
  /** (#430) The clock Today reads, so a suspended workout says Paused here too. */
  now?: Date;
  onResume?: () => void;
  /** (#297) Slots skipped today, marked where the sequence moved them. */
  skipped?: ReadonlySet<string>;
  /** (#297) Why days differ in exercises: shown until tapped away, for this app session only. */
  explainer?: boolean;
  onDismissExplainer?: () => void;
  /**
   * (#476) The composed week rotation the split screen built (or a fresh one no one has edited
   * yet). Absent on an older state before the split screen ever ran: the week strip, "why today"
   * line, up-next card and the superset card below all stay hidden rather than guess a week.
   */
  week?: WeekPlan | null;
  /** The plan's day names from the day up next, in order: the strip, today line and up-next card read them. */
  sequence?: string[];
  /** (#7) Today's own workout when a today-only pick replaced the plan's day: the plan's day stays next. */
  todayName?: string;
  /** (#476) "Change my rotation": opens the split screen. */
  onOpenSplit?: () => void;
}

const stats = (day: { exercises: number; sets: number; minutes: number; approx: boolean }) =>
  [`${day.exercises} ${day.exercises === 1 ? 'exercise' : 'exercises'}`, `${day.sets} ${day.sets === 1 ? 'set' : 'sets'}`,
    day.exercises > 0 ? `${day.approx ? '≈' : ''}${day.minutes} min` : ''].filter(Boolean).join(' · ');

function Chip({ chip }: { chip: { tone: string; label: string } | null }) {
  return chip ? <span className={`plan-chip plan-chip--${chip.tone}`}>{chip.label}</span> : null;
}

export default function PlanScreen({
  profile,
  upcoming = [],
  focus = [],
  program,
  today,
  todayIds = [],
  history,
  unit,
  onOpenSettings,
  onViewDay,
  onOpenLibrary,
  onOpenExercises,
  described,
  todayBar,
  onUndo,
  current,
  now,
  onResume,
  skipped,
  explainer,
  onDismissExplainer,
  week,
  sequence,
  todayName,
  onOpenSplit,
}: Props) {
  const [tab, setTab] = useState<'week' | 'equipment'>('week');
  const dayIds = program.exercises.map((exercise) => exercise.exerciseId);
  const daySets = Object.fromEntries(program.exercises.map((exercise) => [exercise.exerciseId, exercise.sets]));

  // (#476) Today and tomorrow's entries in the composed week, read by date, never by array position
  // (a stale week from a different Monday just finds nothing and the three cards below stay hidden).
  const clock = now ?? new Date();
  const todayKey = dayKey(clock);
  const weekTodayIndex = week ? week.days.findIndex((day) => day.date === todayKey) : -1;
  const weekToday = weekTodayIndex >= 0 ? week!.days[weekTodayIndex] : null;
  const weekNext = weekTodayIndex >= 0 && weekTodayIndex + 1 < week!.days.length ? week!.days[weekTodayIndex + 1] : null;
  const weekAfterNext = weekTodayIndex >= 0 && weekTodayIndex + 2 < week!.days.length ? week!.days[weekTodayIndex + 2] : null;

  // (#476) Today's real supersets, reusing the generator's own pairing (lesson: reuse, don't rebuild);
  // this is independent of the week's own `supersets` guess, which only predicts a short day in advance.
  const todayPairIndices = sessionPairs(dayIds.map((exerciseId) => ({ exerciseId })), profile, program.minutes);
  const pairedIndex = new Set(todayPairIndices.flat());

  // (#476 Plan) Today's per-exercise reason tags: the same `daysSinceTrained` map the split screen
  // reads, folded onto each exercise's primary muscle (lesson 33: reuse, don't recompute). `sore` is
  // left empty here — an exercise the composer actually scheduled for today was, by construction,
  // not left off for soreness, so there is nothing stored on `WeekPlan` to read for it.
  const musclesSince = daysSinceTrained(history, clock);
  const todayAbsAdded = weekToday?.type === 'Abs';
  const reasonTag = (exerciseId: string) => {
    const muscle = exerciseById(exerciseId)?.muscles[0];
    return muscle ? exerciseReasonTag(muscle, musclesSince, [], todayAbsAdded) : null;
  };
  const exerciseMeta = (exercise: ProgramExercise) =>
    `${exerciseById(exercise.exerciseId)?.muscles[0] ?? ''} · ${exercise.sets} × ${exercise.repRange[0] === exercise.repRange[1] ? exercise.repRange[1] : `${exercise.repRange[0]}–${exercise.repRange[1]}`}`;

  /** (#7) The plan's day names from today on: a today-only pick takes today's slot, the plan's day stays next. */
  const days = useMemo(() => (sequence?.length ? (todayName ? [todayName, ...sequence] : sequence) : []), [sequence, todayName]);

  // (#476 Plan) The status pills: a 2-3 word summary of today's muscle state, from the same day
  // type and idle-core read the "why today" line and the superset card already use (lesson 33).
  const statusPills = todayAbsAdded ? ['Core added'] : [];

  const available = useMemo(() => {
    const caps = capabilitiesFor(profile);
    const excluded = new Set(profile.exclusions);
    return EXERCISES.filter((exercise) => canPerform(profile, exercise, caps) && !excluded.has(exercise.id));
  }, [profile]);

  // A described day is named after what it trains, so it needs no focus words (#193).
  const todayFocus = described ? '' : plainFocus(focus, todayIds);
  const progress = current ? sessionProgress(current) : null;
  const todayChip = progress
    ? { tone: 'progress', label: `${current && now && idleState(current, now.getTime()) !== 'active' ? 'Paused' : 'In progress'} · ${progress.done} of ${progress.total} sets` }
    : described ? describedChip(described) : feasibilityChip(program.feasibility);

  return (
    <div className="screen plan-screen">
      <header className="screen-header">
        <div>
          <h1 className="page-title">Your plan.</h1>
        </div>
      </header>
      <p className="plan-usual">
        <span>{usualLine(profile)}</span>
        <button type="button" className="plan-usual__edit" onClick={onOpenSettings}>Edit</button>
      </p>

      <div className="segmented" role="tablist" aria-label="Plan views">
        <button role="tab" aria-selected={tab === 'week'} className={tab === 'week' ? 'on' : ''} onClick={() => setTab('week')}>
          Your week
        </button>
        <button
          role="tab"
          aria-selected={tab === 'equipment'}
          className={tab === 'equipment' ? 'on' : ''}
          onClick={() => setTab('equipment')}
        >
          Equipment
        </button>
      </div>

      {tab === 'week' ? (
        <>
          <div className="plan-rows">
            <section className="plan-row plan-row--today" aria-label="Today">
              <span className="plan-row__top">
                <span className="plan-row__label">Today</span>
                <Chip chip={todayChip} />
              </span>
              <span className="plan-row__title">
                <strong className="plan-row__name">{today.name}</strong>
                {todayFocus && <span className="plan-row__focus">{todayFocus}</span>}
              </span>
              <span className="plan-row__stats">
                <span>{stats(today)}</span>
                {current && onResume ? (
                  <button type="button" className="plan-row__view" onClick={onResume}>Resume</button>
                ) : (
                  <button type="button" className="plan-row__view" onClick={() => onViewDay(0)}>View</button>
                )}
              </span>
              <TodayOnlyBar bar={todayBar} onUndo={onUndo} />
            </section>
            {upcoming.map((day, index) => (
              <section className="plan-row" key={day.id} aria-label={index === 0 ? 'Next' : 'Then'}>
                <span className="plan-row__top">
                  <span className="plan-row__label">
                    {index === 0 ? 'Next' : 'Then'}{skipped?.has(day.id) ? ' · skipped today' : ''}
                  </span>
                  <Chip chip={day.feasibility ? feasibilityChip(day.feasibility)
                    : day.status === 'infeasible' ? { tone: 'none', label: 'Not enough equipment' }
                    : day.status === 'limited' ? { tone: 'limited', label: 'Limited' } : null} />
                </span>
                <span className="plan-row__title">
                  <strong className="plan-row__name">{day.name}</strong>
                  <span className="plan-row__focus">{plainFocus(day.focus, day.exerciseIds ?? [])}</span>
                </span>
                <span className="plan-row__stats"><span>{stats(day)}</span></span>
              </section>
            ))}
            {upcoming.length > 0 && (
              <p className="data-note plan-loop">Then the plan starts again from {program.name}. Days move only when you finish or skip one.</p>
            )}
          </div>
          {/*
           * (#476) The week strip and "why today" line sit below Today/Next/Then rather than above
           * them: the three rows must stay fully clear of the Start button at 390x844 and 360x780
           * (plan-page.mjs's shape check), and putting the strip first would push "Then" under the
           * fold on exactly those sizes.
           */}
          {week && (
            <WeekStrip
              week={week}
              now={clock}
              mode="compact"
              labels={days.length ? sequenceLabels(sequence ?? [], weekTodayIndex, plannedWeekdays(week, profile.daysPerWeek), todayName, current ? undefined : doneTodayName(history, clock) ?? undefined) : undefined}
              trained={trainedLabels(history, week.days.map((day) => day.date))}
            />
          )}
          {weekToday && (
            <p className="data-note plan-why-today">
              <span>
                {days[0] ?? DAY_TYPE_WORD[weekToday.type]} today{todayName || (!days.length && weekToday.changedByYou) ? ' — you changed it' : ''}.
              </span>
              {onOpenSplit && (
                <button type="button" className="text-link plan-why-today__change" onClick={onOpenSplit}>
                  Change ›
                </button>
              )}
            </p>
          )}
          {statusPills.length > 0 && (
            <div className="chip-row plan-pills" role="list" aria-label="Today's muscle status">
              {statusPills.map((pill) => (
                <span className="chip" role="listitem" key={pill}>{pill}</span>
              ))}
            </div>
          )}
          {program.exercises.length > 0 && (
            <div className="plan-exercises" role="list" aria-label="Today's exercises">
              {program.exercises.map((exercise, index) => {
                const pair = todayPairIndices.find(([a]) => a === index);
                // The second half of a pair renders nowhere on its own: the pair's card above covers it.
                if (!pair && pairedIndex.has(index)) return null;
                if (pair) {
                  const [a, b] = pair;
                  const exerciseA = program.exercises[a];
                  const exerciseB = program.exercises[b];
                  return (
                    <div className="card plan-superset" role="listitem" key={exerciseA.exerciseId}>
                      <div className="plan-superset__head">
                        <span className="kicker">Superset</span>
                        <span className="data-note">Rest 90s after both.</span>
                      </div>
                      <div className="plan-superset__row">
                        <span className="plan-superset__slot">A1</span>
                        <span className="plan-superset__body">
                          <strong className="plan-superset__name">{exerciseA.name}</strong>
                          <span className="plan-superset__meta">{exerciseMeta(exerciseA)}</span>
                        </span>
                      </div>
                      <div className="plan-superset__row">
                        <span className="plan-superset__slot">A2</span>
                        <span className="plan-superset__body">
                          <strong className="plan-superset__name">{exerciseB.name}</strong>
                          <span className="plan-superset__meta">{exerciseMeta(exerciseB)}</span>
                        </span>
                      </div>
                    </div>
                  );
                }
                const tag = reasonTag(exercise.exerciseId);
                return (
                  <div className="card plan-exercise" role="listitem" key={exercise.exerciseId}>
                    <span className="plan-exercise__body">
                      <strong className="plan-exercise__name">{exercise.name}</strong>
                      <span className="plan-exercise__meta">{exerciseMeta(exercise)}</span>
                    </span>
                    {tag && (
                      <span className={`plan-exercise__tag split-map__state split-map__state--${tag.tone}`}>
                        {tag.label}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {weekNext && (
            <button type="button" className="card plan-upnext" onClick={onOpenSplit} disabled={!onOpenSplit}>
              <span className="plan-upnext__body">
                <span className="kicker">Up next</span>
                <span className="plan-upnext__line">{days.length > 1 ? `Next: ${days[1]}` : `Tomorrow: ${DAY_TYPE_WORD[weekNext.type]}${weekNext.supersets ? ', supersets' : ''}`}</span>
                {days.length > 2 ? (
                  <span className="plan-upnext__why">Then {days[2]}.</span>
                ) : !days.length && weekAfterNext && (
                  <span className="plan-upnext__why">Then {WEEKDAY_SHORT[(weekTodayIndex + 2) % 7]}: {DAY_TYPE_WORD[weekAfterNext.type]}.</span>
                )}
              </span>
              {onOpenSplit && <span className="plan-upnext__chev"><ChevronIcon /></span>}
            </button>
          )}
          {onOpenSplit && (
            <button type="button" className="text-link plan-open-split" onClick={onOpenSplit}>
              Change my rotation
            </button>
          )}
          {/* (design P1) The explainer left the top of the screen: the week's days come first. */}
          {explainer && upcoming.length > 0 && (
            <p className="plan-explainer">
              <span>Days differ in exercises because heavy presses rest longer than curls. Time and effort stay even.</span>
              <button type="button" className="plan-explainer__close" onClick={onDismissExplainer} aria-label="Dismiss">
                <CloseIcon size={18} />
              </button>
            </p>
          )}
        </>
      ) : (
        <>
          <div className="equipment-card">
            <div className="between">
              <span className="equipment-name">{profile.equipment.length === 0 ? 'Bodyweight' : isGymKit(profile) ? 'Your gym' : 'Home'}</span>
              <button className="text-link" onClick={onOpenSettings}>
                Edit
              </button>
            </div>
            <span className="equipment-list">
              {profile.equipment.length === 0 ? 'Bodyweight only' : profile.equipment.join(' · ')}
              {profile.support.length > 0 ? ` · ${profile.support.join(' · ')}` : ''}
            </span>
          </div>

          <p className="note-card">
            Only supported exercises appear in your workout. Equipment changes are previewed before
            applying.
          </p>

          <div className="section-head" style={{ margin: '0 0 6px' }}>
            <h2 className="section-title">Available exercises</h2>
            <button className="text-link" onClick={onOpenLibrary}>
              Library
            </button>
          </div>

          <div className="exercise-list">
            {available.slice(0, 6).map((exercise) => {
              return (
                <button className="exercise-row" key={exercise.id} onClick={onOpenLibrary}>
                  <Demo exerciseId={exercise.id} name={exercise.name} className="row-photo" />
                  <span className="row-body">
                    <strong className="row-name">{exercise.name}</strong>
                    <span className="row-meta">{catalogRowMeta(exercise, profile, history, unit, dayIds, daySets)}</span>
                  </span>
                  <span className="chev">
                    <ChevronIcon />
                  </span>
                </button>
              );
            })}
          </div>
          <button className="secondary" style={{ marginTop: 14 }} onClick={onOpenLibrary}>
            Browse all {EXERCISES.length} exercises
          </button>
          <button className="secondary" style={{ marginTop: 8 }} onClick={onOpenExercises}>
            Search {EXERCISES.length + LIBRARY_ROWS} exercises
          </button>
          <p className="data-note">
            {EQUIPMENT_OPTIONS.filter((item) => profile.equipment.includes(item)).length} primary and{' '}
            {SUPPORT_OPTIONS.filter((item) => profile.support.includes(item)).length} support items
            selected.
          </p>
        </>
      )}
    </div>
  );
}
