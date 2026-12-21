import type { WorkoutFeedback, WorkoutRecord } from '../types';
import { FEEDBACK_CHOICES } from '../lib/feedback';
import type { ProgressionLine } from '../lib/liveProgression';
import { useState } from 'react';
import { ArrowIcon, CheckIcon } from '../components/ui/Icons';
import { FIRST_BACKUP } from '../lib/dataHome';

/** The write covering this recap's answer, as the app last observed it. */
export interface FeedbackWrite {
  key: string;
  kind: 'saving' | 'saved' | 'error';
}

interface Props {
  workout: WorkoutRecord;
  /** Original → adapted → actual → next, with the reason, per exercise. */
  progression: ProgressionLine[];
  /** One record-backed win, from `recapHighlight`. */
  highlight: string;
  feedbackWrite: FeedbackWrite | null;
  onFeedback: (workoutId: string, value: WorkoutFeedback | null) => void;
  onRetryFeedback: () => void;
  onViewHistory: () => void;
  onBackToday: () => void;
  /** (#258) First finished workout and no backup yet: offer one, once. */
  offerBackup?: boolean;
  onBackup?: () => void;
  /** (#255) Open the Send feedback sheet. */
  onSendFeedback?: () => void;
}

// shortcut: reshapes `progressionLines` strings ("5/5 sets · best 6 reps @ 45 lb total", "4 reps @ 50 lb total");
// give ProgressionLine structured fields if those formats ever change.
/** (design P1) "Did 5 of 5 sets, best 6 reps at 45 lb total (plan 5 × 4–6)". */
function didLine(line: ProgressionLine): string {
  const did = line.performed
    ? line.performed.replace(/^(\d+)\/(\d+) (sets?) · best /, 'Did $1 of $2 $3, best ').replace(' @ ', ' at ')
    : 'Nothing logged';
  // No-break spaces and joiners keep "(plan 3 × 6–10)" on one line.
  return `${did} (plan\u00a0${line.original.replace(/ /g, '\u00a0').replace(/–/g, '\u2060–\u2060')})`;
}

/** (design P1) "Next time: 50 lb total × 4": the load first, then the reps. */
function nextLine(next: string): string {
  const m = next.match(/^(\d+) reps @ (\d.*)$/);
  return `Next time: ${m ? `${m[2]} × ${m[1]}` : next.replace(/^Same as today$/, 'same as today')}`;
}

function minutesOf(workout: WorkoutRecord): number {
  if (workout.endedAt) {
    // (#430) Time away from a resumed workout sits in pausedMs and is left out.
    const span = (Date.parse(workout.endedAt) - Date.parse(workout.date)) / 60000;
    const away = (workout.pausedMs ?? 0) / 60000;
    if (Number.isFinite(span) && span > 0) return Math.max(1, Math.round(span - away));
  }
  return workout.durationMin ?? 1;
}

export default function RecapScreen({
  workout,
  progression,
  highlight,
  feedbackWrite,
  onFeedback,
  onRetryFeedback,
  onViewHistory,
  onBackToday,
  offerBackup = false,
  onBackup,
  onSendFeedback,
}: Props) {
  // (#258) Hidden for this visit once used or dismissed; the offer's own condition keeps it to one workout.
  const [backupHidden, setBackupHidden] = useState(false);
  const feedback = workout.feedback;
  const setCount = workout.exercises.reduce(
    (sum, exercise) => sum + exercise.performed.filter((set) => set.done).length,
    0,
  );
  const exerciseCount = workout.exercises.filter((exercise) =>
    exercise.performed.some((set) => set.done),
  ).length;
  // Work set aside today, counted from what was actually left pending.
  const skippedCount = workout.exercises.reduce(
    (sum, exercise) =>
      sum + (exercise.skipped ? exercise.performed.filter((set) => !set.done).length : 0),
    0,
  );

  // "Saved" is only ever claimed for a write this app verified. A value that
  // arrived from storage is already saved; a pending or failed write is not.
  const key = `${workout.id}:${feedback ?? 'none'}`;
  const write = feedbackWrite && feedbackWrite.key === key ? feedbackWrite.kind : null;
  const status: 'idle' | 'saving' | 'saved' | 'error' =
    write ?? (feedback ? 'saved' : 'idle');

  return (
    <div className="screen no-tabs">
      <div className="recap">
        <div className="check-ring" aria-hidden="true">
          <CheckIcon size={38} />
        </div>
        {highlight !== 'Work recorded' && <span className="recap-kicker">Work recorded</span>}
        <h1 className="recap-title">{highlight}</h1>
        <p className="recap-sub">
          {workout.name}
          {workout.completedEarly ? ' · Finished early' : ''}
        </p>

        <div className="recap-stats">
          <div className="stat">
            <span className="stat-value">{minutesOf(workout)}</span>
            <span className="stat-label">{minutesOf(workout) === 1 ? 'Minute' : 'Minutes'}</span>
          </div>
          <div className="stat">
            <span className="stat-value">{setCount}</span>
            <span className="stat-label">Sets logged</span>
          </div>
          <div className="stat">
            <span className="stat-value">{exerciseCount}</span>
            <span className="stat-label">Exercises</span>
          </div>
        </div>

        <section className="feedback">
          <h2>How did today fit?</h2>
          <p>Optional. Saved with this workout only.</p>
          <div className="feedback-btns">
            {FEEDBACK_CHOICES.map((choice) => (
              <button
                key={choice.value}
                className={feedback === choice.value ? 'on' : ''}
                aria-pressed={feedback === choice.value}
                onClick={() => onFeedback(workout.id, choice.value)}
              >
                {choice.label}
              </button>
            ))}
          </div>
          <p className="data-note" role="status">
            {status === 'saving' && 'Saving…'}
            {status === 'saved' && 'Saved with this workout.'}
            {status === 'error' && 'Not saved yet. Your answer is only in this tab.'}
            {status === 'error' && (
              <>
                {' '}
                <button className="text-link" onClick={onRetryFeedback}>
                  Retry save
                </button>
              </>
            )}
          </p>
          {feedback && (
            <button className="text-link" onClick={() => onFeedback(workout.id, null)}>
              Clear answer
            </button>
          )}
        </section>

        {offerBackup && onBackup && !backupHidden && (
          <section className="recap-backup" aria-label="Back up">
            <p>{FIRST_BACKUP}</p>
            <div className="recap-backup__actions">
              <button className="secondary" onClick={() => { setBackupHidden(true); onBackup(); }}>
                Back up now
              </button>
              <button className="text-link" onClick={() => setBackupHidden(true)}>
                Not now
              </button>
            </div>
          </section>
        )}

        {skippedCount > 0 && (
          <p className="recap-note">
            {skippedCount} {skippedCount === 1 ? 'set was' : 'sets were'} skipped today. Nothing was
            recorded for that work, and it is not owed later.
          </p>
        )}

        {progression.length > 0 && (
          <section aria-label="Progress by exercise">
            <div className="list-head">
              <h2>What moved</h2>
              <span>From your records</span>
            </div>
            {progression.map((line) => (
              <div className="card" key={line.exerciseId} style={{ marginBottom: 10 }}>
                <div className="context-row" style={{ borderBottom: 0 }}>
                  <strong>{line.name}</strong>
                  <span className="tag">{line.adapted}</span>
                </div>
                <p className="data-note recap-move">{didLine(line)}</p>
                <p className="data-note recap-move recap-move--next">{nextLine(line.next)}</p>
                <p className="data-note">{line.reason}</p>
              </div>
            ))}
          </section>
        )}

        <p className="recap-note">
          Only completed sets were recorded. There is no automatic catch-up work.
        </p>

        {onSendFeedback && (
          <p className="recap-note recap-feedback">
            Something off, or something you liked?{' '}
            <button className="text-link" onClick={onSendFeedback}>
              Send feedback
            </button>
          </p>
        )}

        <div className="recap-actions">
          {/* (design P1) Back to Today is the one main action; history is the quieter one. */}
          <button className="primary" onClick={onBackToday}>
            Back to Today
            <ArrowIcon />
          </button>
          <button className="secondary" onClick={onViewHistory}>
            View workout history
          </button>
        </div>
      </div>
    </div>
  );
}
