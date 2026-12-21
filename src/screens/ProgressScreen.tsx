import { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { loadModeOf, NEEDS_LOAD_REASON, needsLoad, setText, setUnit } from '../data/flagship';
import { repsCap } from '../lib/validate';
import {
  calibrationInputValue, correctionBlur, correctionKeystroke, loadLimitMessage, correctionRepsBlur, correctionRepsKeystroke, repsLimitMessage, unitLabel,
} from '../lib/units';
import { plannedLoad } from '../lib/liveProgression';
import { bestCompletedSet, exerciseInWorkout } from '../lib/plan';
import { doneSets, progressTotals, trainedMinutes } from '../lib/progressTotals';
import type { Profile, Unit, WorkoutFeedback, WorkoutRecord } from '../types';
import { FEEDBACK_CHOICES, feedbackLabel } from '../lib/feedback';
import { ArrowIcon, CheckIcon, ChevronIcon, DownloadIcon } from '../components/ui/Icons';

interface Props {
  history: WorkoutRecord[];
  unit: Unit;
  /** The profile's confirmed loads, so a rack load reads like the target. */
  loads?: Profile['loads'];
  /** (#293) Opens the backup sheet; nothing is saved until the user confirms there. */
  onBackup: () => void;
  onCorrect: (
    workoutId: string,
    exerciseIndex: number,
    setIndex: number,
    patch: { weight?: number; reps?: number; done?: boolean },
    /** Why the typed value was refused; the patch then carries the focus value (#101, #109). */
    refused?: string,
  ) => void;
  onDelete: (workoutId: string) => void;
  onFeedback: (workoutId: string, value: WorkoutFeedback | null) => void;
  /**
   * (#430) The open workout's slight resume row (the same one Today shows), or nothing. It replaces the
   * empty state's Resume and Finish buttons; the empty state then has no primary button.
   */
  openRow?: ReactNode;
  /** (#430) The open workout's name and logged sets, for the empty state's "count once you save" line. */
  openWorkout?: { name: string; sets: number } | null;
  /** Opens today's preview (Today's Start). */
  onStartToday: () => void;
  /** Today has nothing to start, as Today's own Preview button is then disabled. */
  startDisabled?: boolean;
  /** (#520) The body trend card and its Add button, at the top of Overview (and under the empty state). */
  body?: ReactNode;
  /** (#519) Progress › Weeks: the weekly reviews, derived from history. */
  weeks?: ReactNode;
  /** Which view opens first; tests render Session history directly. */
  initialTab?: 'overview' | 'history' | 'weeks';
}

const minutesOf = (workout: WorkoutRecord) => trainedMinutes(workout).minutes;
const setsOf = doneSets;

function dateParts(iso: string): { month: string; day: string } {
  const date = new Date(iso);
  return {
    month: date.toLocaleDateString(undefined, { month: 'short' }),
    day: date.toLocaleDateString(undefined, { day: 'numeric' }),
  };
}

const CHART_W = 316;
const CHART_H = 128;

export default function ProgressScreen({
  history,
  unit,
  loads = {},
  onBackup,
  onCorrect,
  onDelete,
  onFeedback,
  openRow,
  openWorkout = null,
  onStartToday,
  startDisabled = false,
  body,
  weeks,
  initialTab = 'overview',
}: Props) {
  const [tab, setTab] = useState<'overview' | 'history' | 'weeks'>(initialTab);
  const [openId, setOpenId] = useState<string | null>(null);
  /** The weight a history field held when focused; a refused load reverts to it (#101). */
  const focusedLoad = useRef<number | null>(null);
  /** The reps a history field held when focused; refused reps revert to it (#109). */
  const focusedReps = useRef<number | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');
  /** The exercise whose weight correction was just refused, as `workoutId:exerciseIndex`. */
  const [refused, setRefused] = useState('');

  const sessions = useMemo(
    () => [...history].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
    [history],
  );

  const exerciseOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const workout of sessions) {
      for (const exercise of workout.exercises) {
        if (!seen.has(exercise.exerciseId)) seen.set(exercise.exerciseId, exercise.name);
      }
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [sessions]);

  const activeExerciseId = selectedId || exerciseOptions[0]?.id || '';

  const series = useMemo(() => {
    if (!activeExerciseId) return [];
    return sessions
      .map((workout) => {
        // Repeated segments (a swap keeps the done sets and returns the rest)
        // all count; the first segment alone would understate the chart.
        const found = exerciseInWorkout(workout, activeExerciseId);
        if (!found) return null;
        // Only a completed set is a performance: an untouched prescription is not.
        const best = bestCompletedSet(found.done);
        if (!best) return null;
        return {
          workoutId: workout.id,
          workoutName: workout.name,
          date: workout.date,
          best: best.weight,
          reps: best.reps,
        };
      })
      .filter(
        (item): item is {
          workoutId: string;
          workoutName: string;
          date: string;
          best: number;
          reps: number;
        } => item !== null,
      )
      .reverse()
      .slice(-8);
  }, [activeExerciseId, sessions]);

  // A bodyweight or hold exercise has no load to chart; its recorded count is
  // shown as it was logged instead of as a zero-kg strength record.
  // shortcut: the flag is per exercise, so a lifted movement that once logged
  // a zero-kg set still charts that one point on the baseline.
  const weighted = series.some((point) => point.best > 0);
  const latest = series[series.length - 1];
  // The program owns per-hand vs total; "18 kg" alone would drop that.
  const loadMode = loadModeOf(activeExerciseId);
  const loadText = (kg: number) =>
    kg <= 0
      ? 'Bodyweight'
      : `${plannedLoad(loads, history, activeExerciseId, unit)(kg)} ${unitLabel(unit)}${loadMode === 'each' ? ' each' : loadMode === 'total' ? ' total' : ''}`;
  const dayLabel = (iso: string) => `${dateParts(iso).month} ${dateParts(iso).day}`;
  const sessionLabel = (point: { date: string; workoutName: string }) => `${dayLabel(point.date)}, ${point.workoutName}`;
  const activeName = exerciseOptions.find((option) => option.id === activeExerciseId)?.name ?? 'exercise';

  const totals = progressTotals(sessions);

  const max = Math.max(...series.map((point) => point.best), 1);
  const points = series.map((point, index) => {
    const x = 12 + (index * (CHART_W - 24)) / Math.max(1, series.length - 1);
    const y = CHART_H - 18 - (point.best / max) * (CHART_H - 36);
    return { ...point, x, y };
  });
  const path = points.map((point) => `${point.x},${point.y}`).join(' ');

  // (#430) No finished workout: the page is the title, the open-workout row and one card, as in the mock.
  // There is nothing to back up or list yet, so the backup icon and the view switch wait for one.
  const empty = totals.workouts === 0;

  return (
    <div className="screen">
      <header className="screen-header">
        <div>
          <h1 className="page-title">Progress.</h1>
        </div>
        {!empty && (
          <button className="icon-btn" onClick={onBackup} aria-label="Back up workouts">
            <DownloadIcon />
          </button>
        )}
      </header>
      {openRow}
      {!empty && (
        <>
          <p className="page-sub">What you have logged so far.</p>

          <div className="segmented" role="tablist" aria-label="Progress views">
            <button
              role="tab"
              aria-selected={tab === 'overview'}
              className={tab === 'overview' ? 'on' : ''}
              onClick={() => setTab('overview')}
            >
              Overview
            </button>
            <button
              role="tab"
              aria-selected={tab === 'history'}
              className={tab === 'history' ? 'on' : ''}
              onClick={() => setTab('history')}
            >
              Session history
            </button>
            {weeks && (
              <button
                role="tab"
                aria-selected={tab === 'weeks'}
                className={tab === 'weeks' ? 'on' : ''}
                onClick={() => setTab('weeks')}
              >
                Weeks
              </button>
            )}
          </div>
        </>
      )}

      {empty ? (
        // (#294, #430) No finished workout yet: say what is missing and the one action that fixes it.
        <section className="t7-card progress-empty">
          <h2 className="progress-empty__title">No finished workouts yet</h2>
          {openWorkout ? (
            // (#430) The row above resumes it; nothing here competes with it.
            <p>
              Your totals and history show up here after you finish a workout.
              {openWorkout.sets > 0
                ? ` Your ${openWorkout.sets} ${openWorkout.name} ${openWorkout.sets === 1 ? 'set counts' : 'sets count'} once you save the workout.`
                : ''}
            </p>
          ) : (
            <>
              <p>After it, you'll see your workouts, sets and minutes here, and a chart for each lift.</p>
              <button className="primary" onClick={onStartToday} disabled={startDisabled}>
                Start today's workout
                <ArrowIcon />
              </button>
            </>
          )}
        </section>
      ) : tab === 'weeks' && weeks ? (
        weeks
      ) : tab === 'overview' ? (
        <>
          <div className="stats-3">
            <div className="stat">
              <span className="stat-label">Workouts</span>
              <span className="stat-value">{totals.workouts}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Sets</span>
              <span className="stat-value">{totals.sets}</span>
            </div>
            <div className="stat">
              <span className="stat-label">Minutes</span>
              <span className="stat-value">{totals.minutes}</span>
            </div>
          </div>
          <p className="stats-note" style={{ marginTop: 8 }}>
            All time.{totals.approx ? ' Minutes include planned time for older workouts.' : ''}
          </p>

          <div className="card">
            <h2 className="card-title">Working loads</h2>
            {exerciseOptions.length > 0 ? (
              <>
                <select
                  className="select"
                  style={{ marginTop: 14 }}
                  value={activeExerciseId}
                  onChange={(event) => setSelectedId(event.target.value)}
                  aria-label="Exercise to chart"
                >
                  {exerciseOptions.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
                <p className="data-note" style={{ marginTop: 10 }}>
                  {weighted ? `Heaviest set per session, in ${unit}.` : 'Best set per session.'}
                </p>
                {series.length === 0 ? (
                  <p className="data-note" style={{ marginTop: 14 }}>
                    No completed sets recorded for this exercise yet.
                  </p>
                ) : weighted ? (
                  <>
                    {/* One dot is not a line: say when the line starts instead of drawing a lone point. */}
                    {series.length === 1 ? (
                      <p className="lift-empty">One {activeName} session so far. Your line starts after the next one.</p>
                    ) : (
                    <svg
                      className="chart"
                      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                      role="img"
                      aria-label={`Best set load for ${activeName} across ${series.length} sessions`}
                    >
                      <defs>
                        <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--chart-fill)" stopOpacity="var(--chart-fill-opacity)" />
                          <stop offset="100%" stopColor="var(--chart-fill)" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <line x1="8" y1={CHART_H - 18} x2={CHART_W - 8} y2={CHART_H - 18} stroke="var(--chart-axis)" />
                      {points.length > 1 && (
                        <polygon
                          points={`${path} ${points[points.length - 1].x},${CHART_H - 18} ${points[0].x},${CHART_H - 18}`}
                          fill="url(#fill)"
                        />
                      )}
                      {points.length > 1 && (
                        <polyline
                          points={path}
                          fill="none"
                          stroke="var(--chart-line)"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                      {points.map((point, index) => (
                        <circle
                          key={point.workoutId}
                          cx={point.x}
                          cy={point.y}
                          r={index === points.length - 1 ? 4.5 : 3}
                          fill={index === points.length - 1 ? 'var(--chart-dot-latest)' : 'var(--chart-dot)'}
                        />
                      ))}
                    </svg>
                    )}
                    <div className="context-row" style={{ borderBottom: 0 }}>
                      <span>Best set{latest ? `, ${dayLabel(latest.date)}` : ''}</span>
                      <span>
                        {loadText(latest?.best ?? 0)} × {setText(activeExerciseId, latest?.reps ?? 0)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div style={{ marginTop: 10 }}>
                    {series.slice(-4).map((point) => (
                      <div className="context-row" key={point.workoutId} style={{ borderBottom: 0 }}>
                        <span>{sessionLabel(point)}</span>
                        <span>{setText(activeExerciseId, point.reps)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </div>
          {/* Workouts lead the screen; this week's body numbers come after them. */}
          {body && <div className="body-pg" style={{ marginTop: 16 }}>{body}</div>}
        </>
      ) : (
        <div className="history-list">
          {sessions.map((workout) => {
            const parts = dateParts(workout.date);
            const open = openId === workout.id;
            return (
              <div key={workout.id}>
                <button
                  className="history-row"
                  onClick={() => setOpenId(open ? null : workout.id)}
                  aria-expanded={open}
                >
                  <span className="history-date">
                    <span>{parts.month}</span>
                    <strong>{parts.day}</strong>
                  </span>
                  <span>
                    <strong className="history-name">{workout.name}</strong>
                    <span className="history-meta">
                      {minutesOf(workout)} min · {setsOf(workout)} {setsOf(workout) === 1 ? 'set' : 'sets'}
                      {workout.completedEarly ? ' · Finished early' : ''}
                    </span>
                  </span>
                  <span className="chev" style={{ transform: open ? 'rotate(90deg)' : 'none' }}>
                    <ChevronIcon />
                  </span>
                </button>

                {open && (
                  <div className="history-detail">
                    <p className="data-note" style={{ marginTop: 0 }}>
                      Recorded sets can be corrected here. Changes save immediately and never modify the
                      original prescription.
                    </p>
                    {workout.exercises.map((exercise, exerciseIndex) => {
                      const done = exercise.performed.filter((set) => set.done).length;
                      const timed = setUnit(exercise.exerciseId) === 'seconds';
                      const loaded = needsLoad(exercise.exerciseId);
                      const exerciseKey = `${workout.id}:${exerciseIndex}`;
                      const blocked = (set: { weight: number; done: boolean }) => loaded && !set.done && set.weight <= 0;
                      const missingReps = (set: { reps: number; done: boolean }) => !set.done && set.reps <= 0;
                      return (
                        <div className="history-ex" key={`${exercise.exerciseId}-${exerciseIndex}`}>
                          <div className="history-ex-head">
                            <span>{exercise.name}</span>
                            <span className="tag">
                              {timed
                                ? `${exercise.planned.length} ${exercise.planned.length === 1 ? 'set' : 'sets'} · ${setText(exercise.exerciseId, exercise.planned.map((set) => set.reps))}`
                                : `${exercise.planned.length} × ${exercise.planned[0]?.reps ?? 0}`} prescribed
                              {' · '}
                              {done} done
                              {exercise.skipped ? ' · Skipped' : ''}
                            </span>
                          </div>
                          <div className="history-sets">
                            {exercise.performed.map((set, setIndex) => (
                              <span className={`mini-set ${set.done ? 'done' : ''}`} key={setIndex}>
                                {!timed && (
                                  <>
                                    {/* Saved per keystroke; a missing (#103) or over-limit (#101) load reverts to the focus value on blur. */}
                                    <input
                                      type="number"
                                      key={unit}
                                      aria-label={`Correct weight for set ${setIndex + 1} of ${exercise.name}`}
                                      defaultValue={calibrationInputValue(set.weight, unit)}
                                      onFocus={() => { focusedLoad.current = set.weight; }}
                                      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                                      onChange={(event) => {
                                        const kg = correctionKeystroke(event.target.value, unit,
                                          focusedLoad.current ?? set.weight, loaded && set.done);
                                        if (kg !== null) onCorrect(workout.id, exerciseIndex, setIndex, { weight: kg });
                                      }}
                                      onBlur={(event) => {
                                        const focused = focusedLoad.current ?? set.weight;
                                        focusedLoad.current = null;
                                        const revert = correctionBlur(event.target.value, unit, focused, loaded && set.done);
                                        setRefused(revert?.reason === 'needs-load' ? exerciseKey : '');
                                        if (!revert) return;
                                        event.target.value = calibrationInputValue(revert.kg, unit);
                                        onCorrect(workout.id, exerciseIndex, setIndex, { weight: revert.kg },
                                          revert.reason === 'limit' ? loadLimitMessage(unit) : undefined);
                                      }}
                                    />
                                    {unitLabel(unit)} ×
                                  </>
                                )}
                                {/* (ISSUE-003) Uncontrolled like the weight box: Backspace leaves a blank draft instead of
                                    snapping back (a logged set refuses 0), and a blank, 0 or refused count reverts on blur. */}
                                <input
                                  type="number"
                                  aria-label={`Correct ${timed ? 'seconds' : 'reps'} for set ${setIndex + 1} of ${exercise.name}`}
                                  defaultValue={set.reps || ''}
                                  onFocus={() => { focusedReps.current = set.reps; }}
                                  onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                                  onChange={(event) => {
                                    const next = correctionRepsKeystroke(event.target.value, focusedReps.current ?? set.reps, repsCap(timed));
                                    if (next) onCorrect(workout.id, exerciseIndex, setIndex, { reps: next.reps },
                                      next.refused ? repsLimitMessage(timed) : undefined);
                                  }}
                                  onBlur={(event) => {
                                    const focused = focusedReps.current ?? set.reps;
                                    focusedReps.current = null;
                                    const revert = correctionRepsBlur(event.target.value, focused, repsCap(timed));
                                    if (revert === null) return;
                                    event.target.value = revert ? String(revert) : '';
                                    onCorrect(workout.id, exerciseIndex, setIndex, { reps: revert });
                                  }}
                                />
                                {timed && ' seconds'}
                                <button
                                  disabled={blocked(set) || missingReps(set)}
                                  onClick={() =>
                                    onCorrect(workout.id, exerciseIndex, setIndex, {
                                      done: !set.done,
                                    })
                                  }
                                  aria-label={
                                    set.done
                                      ? `Unmark set ${setIndex + 1} of ${exercise.name}`
                                      : `Mark set ${setIndex + 1} of ${exercise.name} complete`
                                  }
                                  aria-pressed={set.done}
                                >
                                  {set.done ? <CheckIcon size={13} /> : '○'}
                                </button>
                              </span>
                            ))}
                          </div>
                          {(refused === exerciseKey || exercise.performed.some(blocked)) && (
                            <p className="data-note" role="status">{NEEDS_LOAD_REASON}</p>
                          )}
                          {exercise.performed.some(missingReps) && (
                            <p className="data-note" role="status">Enter {timed ? 'seconds' : 'reps'} to mark the set complete.</p>
                          )}
                        </div>
                      );
                    })}
                    <div className="history-ex">
                      <div className="history-ex-head">
                        <span>How it fit</span>
                        <span className="tag">
                          {workout.feedback ? feedbackLabel(workout.feedback) : 'No answer'}
                        </span>
                      </div>
                      <p className="data-note" style={{ marginTop: 0 }}>
                        Your own answer about this session. Changing or clearing it never touches the
                        recorded sets.
                      </p>
                      <div className="feedback-btns">
                        {FEEDBACK_CHOICES.map((choice) => (
                          <button
                            key={choice.value}
                            className={workout.feedback === choice.value ? 'on' : ''}
                            aria-pressed={workout.feedback === choice.value}
                            aria-label={`${choice.label} for ${workout.name}`}
                            onClick={() => onFeedback(workout.id, choice.value)}
                          >
                            {choice.label}
                          </button>
                        ))}
                        {workout.feedback && (
                          <button
                            className="secondary"
                            aria-label={`Clear feedback for ${workout.name}`}
                            onClick={() => onFeedback(workout.id, null)}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    <button
                      className="danger"
                      style={{ marginTop: 10 }}
                      onClick={() => onDelete(workout.id)}
                    >
                      Delete workout
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {empty && body && <div className="body-pg body-pg--empty">{body}</div>}
      {!empty && (
        <p className="data-note">
          Your workouts are saved on this phone only. Use the download button at the top to back them up.
        </p>
      )}
    </div>
  );
}
