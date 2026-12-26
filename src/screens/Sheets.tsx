import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { EQUIPMENT_OPTIONS, SUPPORT_OPTIONS, exerciseById } from '../data/exercises';
import { gymPatch, showsMyGym } from '../data/gymItems';
import MyGymSheet from '../components/MyGymSheet';
import { gymSummary } from '../lib/myGym';
import { calibrationInputValue, dumbbellLoadsPatch, formatWeight, loadLimitMessage, loadsInputText, overLoadLimit, parseLoads, toKg, unitLabel, unitOf } from '../lib/units';
import { repsCap } from '../lib/validate';
import type { Profile, SetupChoice, Unit, WorkoutExercise } from '../types';
import { plannedLoad } from '../lib/liveProgression';
import { fmtDate, lastExercisePerformance, type Prescription, type ProgressionBasis } from '../lib/progression';
import type { WorkoutRecord } from '../types';
import {
  EQUIPMENT_OPTIONS as SETUPS,
  isGymKit,
  setupFor,
  type Constraints,
  type EquipmentChoice,
} from '../lib/adapt';
import { loadModeOf, needsLoad, setText, setUnit, setsLine } from '../data/flagship';
import {
  MINUTE_OPTIONS,
  PRESETS,
  constraintSentence,
  isPresetActive,
  keywordParser,
  noticeText,
  resolveConstraints,
  type ConstraintNotice,
  type ParsedConstraints,
} from '../lib/constraints';
import { exerciseActions, exerciseHistory, type ExerciseActionId } from '../lib/exerciseActions';
import { MAX_NOTE } from '../lib/notes';
import { PREF_LABEL, conflictChanges, exclusionChange, preferenceChange, type ProfileChange } from '../lib/preferences';
import Sheet from '../components/ui/Sheet';
import Demo from '../components/ui/Demo';
import { isLibraryId } from '../data/library';
import { LibrarySteps } from './libraryParts';
import Icon from '../components/ui/Icon';
import { CheckIcon, LockIcon, PhoneIcon, ShareIcon } from '../components/ui/Icons';
import { currentDevice, installGuide, installSteps, type InstallGuide } from '../lib/install';
import { START_OVER_BLOCKED } from '../lib/storage';
import { applyStoredTheme, readThemePref, writeThemePref, type ThemePref } from '../lib/theme';
import { canVibrate, previewRestCue, readRestCueMode, writeRestCueMode, type RestCueMode } from '../lib/restCue';
import { lastBackupLine, startOverBackupNote } from '../lib/backup';
import { SAFETY_NOTICE } from '../lib/safety';
import { clearReturnToAbout, markReturnToAbout, returnsToAbout } from '../lib/about';
import AboutSheet from './AboutSheet';
import { partnerOf } from '../lib/supersets';
import './supersets.css';

/* ---------------- Adjust today ---------------- */

interface AdjustProps {
  constraints: Constraints;
  originalMinutes: number;
  unit: Unit;
  /** The saved kit: a gym kit is named "Your gym" and never shows a stored rack (#192). */
  profile?: Pick<Profile, 'equipment'> | null;
  onClose: () => void;
  onPreview: (next: Constraints, notices: ConstraintNotice[]) => void;
}

/**
 * One constraint state, three controls. The text box, the preset chips and the
 * details below all write to the same object, so no control can drift from
the others.
 */
export function AdjustSheet({ constraints, originalMinutes, unit, profile, onClose, onPreview }: AdjustProps) {
  const gym = Boolean(profile && isGymKit(profile));
  const [current, setCurrent] = useState(constraints);
  // Starts empty: today's normal plan is not a change, so the box shows an example instead.
  const [text, setText] = useState('');
  const [notices, setNotices] = useState<ConstraintNotice[]>([]);
  // Nothing understood is not the same as nothing to change, so say so.
  const [unread, setUnread] = useState(false);

  const apply = (patch: ParsedConstraints) => {
    const resolved = resolveConstraints(current, patch);
    setCurrent(resolved.constraints);
    setNotices(resolved.notices);
    setUnread(false);
    setText(constraintSentence(resolved.constraints, gym));
  };

  const onText = (value: string) => {
    setText(value);
    const parsed = keywordParser.parse(value);
    const resolved = resolveConstraints(current, parsed);
    setCurrent(resolved.constraints);
    setNotices(resolved.notices);
    setUnread(value.trim().length > 0 && Object.keys(parsed).length === 0);
  };

  const delta = current.minutes - originalMinutes;
  const deltaLabel = delta === 0 ? 'No change' : `${delta > 0 ? '+' : ''}${delta} min`;
  const timeOptions = [...new Set([...MINUTE_OPTIONS, current.minutes])].sort((a, b) => a - b);

  return (
    <Sheet
      title="Adjust today"
      subtitle="Changes apply to today only. Your plan stays the same."
      onClose={onClose}
      variant="adjust"
      footer={
        <button className="pill-primary" onClick={() => onPreview(current, notices)}>
          Preview changes
          <Icon name="arrow_forward" size={20} />
        </button>
      }
    >
      <div className="constraint-input">
        <Icon name="tune" size={18} />
        <input
          aria-label="Tell your coach what changed"
          placeholder='Like "30 min, hotel gym"'
          value={text}
          onChange={(event) => onText(event.target.value)}
        />
      </div>

      {notices.map((notice) => (
        <p key={notice.kind} className="constraint-notice" role="status">
          {noticeText(notice)}
        </p>
      ))}
      {unread && (
        <p className="data-note" role="status">
          No change from that sentence. Use a chip or Edit details so the plan can be adjusted.
        </p>
      )}

      <div className="preset-row">
        {PRESETS.map((preset) => (
          <button
            key={preset.id}
            className="preset-pill"
            aria-pressed={isPresetActive(preset, current)}
            onClick={() => apply(preset.patch)}
          >
            <Icon name={preset.icon} size={16} />
            {preset.label}
          </button>
        ))}
      </div>

      <details className="edit-details">
        <summary>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Icon name="tune" size={18} />
            Edit details
          </span>
          <Icon name="expand_more" size={20} />
        </summary>
        <div className="edit-details__body">
          <div>
            <div className="detail-label">
              <span>Time available · {current.minutes} min</span>
              <span className="detail-delta">{deltaLabel}</span>
            </div>
            <div className="time-grid" style={{ gridTemplateColumns: `repeat(${timeOptions.length}, 1fr)` }}>
              {timeOptions.map((minutes) => (
                <button
                  key={minutes}
                  aria-pressed={current.minutes === minutes}
                  onClick={() => apply({ minutes })}
                >
                  {minutes} min
                </button>
              ))}
            </div>
            <div className="time-step">
              <button
                className="pill-quiet"
                style={{ flex: 1 }}
                onClick={() => apply({ minutes: current.minutes - 15 })}
                aria-label="15 minutes less"
              >
                −15 min
              </button>
              <button
                className="pill-quiet"
                style={{ flex: 1 }}
                onClick={() => apply({ minutes: current.minutes + 15 })}
                aria-label="15 minutes more"
              >
                +15 min
              </button>
            </div>
          </div>

          <div>
            <div className="detail-label">
              <span>Equipment</span>
            </div>
            {(Object.keys(SETUPS) as EquipmentChoice[]).map((key) => {
              const option = setupFor(key, profile);
              return (
                <button
                  key={key}
                  className="equipment-choice"
                  aria-pressed={current.equipment === key}
                  onClick={() => apply({ equipment: key })}
                >
                  <span className="equipment-choice__box" aria-hidden="true">
                    <Icon name="check" size={15} />
                  </span>
                  <span>
                    <span className="equipment-choice__name">{option.label}</span>
                    <span className="equipment-choice__detail">
                      {key === 'home' && current.loads?.length && !gym
                        ? `Yours: ${current.loads.map((load) => formatWeight(load, unit)).join(', ')}`
                        : option.detail}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </details>
    </Sheet>
  );
}

/* ---------------- Why this target ---------------- */

/** A logged load, by the same rule as the target: accepted prescriptions like it, typed loads exact. */
function loggedLoad(kg: number, unit: Unit, exerciseId: string, loads: Profile['loads'], history: WorkoutRecord[]): string {
  return kg > 0 ? `${plannedLoad(loads, history, exerciseId, unit)(kg)} ${unitLabel(unit)}` : 'Bodyweight';
}

/** "5 sets of 6 reps", "9, 9, 8 reps at 15 kg each" when the sets differ. */
function targetLine(
  planned: { weight: number; reps: number }[],
  unit: Unit,
  exerciseId: string,
  format: (kg: number) => string,
): string {
  if (planned.length === 0) return 'Not set yet';
  const word = setUnit(exerciseId) === 'seconds' ? 'seconds' : 'reps';
  const counts = planned.map((set) => set.reps);
  const reps = counts.every((count) => count === counts[0])
    ? `${planned.length} ${planned.length === 1 ? 'set' : 'sets'} of ${counts[0]} ${word}`
    : `${counts.join(', ')} ${word}`;
  const mode = loadModeOf(exerciseId);
  return planned[0].weight > 0 ? `${reps} at ${format(planned[0].weight)} ${unitLabel(unit)}${mode === 'each' ? ' each' : mode === 'total' ? ' total' : ''}` : reps;
}

/** Bases that follow the usual rules; any other (step down, hold, rack top, mixed load, new range) is its own exception. */
const USUAL_BASES = new Set<ProgressionBasis>(['first-time', 'load-increase', 'rep-increase', 'repeat', 'go-heavier']);

/** Basis-led badge for the hero: a number only when the planned and logged figures on screen give it. */
type WhyBadge = { text: string; tone: 'up' | 'down' | 'hold' | 'new' };
function targetBadge(
  prescription: Prescription | null | undefined,
  planned: { weight: number; reps: number }[],
  done: { weight: number; reps: number }[],
  format: (kg: number) => string,
  unit: Unit,
  timed: boolean,
): WhyBadge | null {
  if (!prescription) return null;
  const { basis } = prescription;
  if (basis === 'first-time' || !prescription.last) return { text: 'New', tone: 'new' };
  if (basis === 'repeat' || basis === 'hold') return { text: 'Hold', tone: 'hold' };
  if (basis === 'deload' || basis === 'stalled') return { text: 'Step down', tone: 'down' };
  if (basis === 'comeback') return { text: 'Comeback', tone: 'down' };
  if (!planned.length || !done.length || timed) return null;
  const same = (values: number[]) => values.every((value) => value === values[0]);
  const todayKg = planned[0].weight;
  const lastKg = Math.max(...done.map((set) => set.weight));
  // Both figures as the sheet prints them, so the badge is the visible difference and never a rounding artefact.
  const shown = (kg: number) => (kg > 0 ? Number(format(kg)) : 0);
  const diff = Math.round((shown(todayKg) - shown(lastKg)) * 100) / 100;
  if (basis === 'load-increase' || basis === 'go-heavier') {
    return same(planned.map((set) => set.weight)) && todayKg > 0 && lastKg > 0 && diff > 0
      ? { text: `+${diff} ${unitLabel(unit)}`, tone: 'up' }
      : null;
  }
  if (basis === 'rep-increase' || basis === 'rack-top') {
    const reps = planned.map((set) => set.reps);
    const lastReps = done.map((set) => set.reps);
    const more = reps[0] - lastReps[0];
    if (same(reps) && same(lastReps) && diff === 0 && more > 0) return { text: `+${more} ${more === 1 ? 'rep' : 'reps'}`, tone: 'up' };
    // Uneven sets or a new load: the direction is still the rule's, but no single number is true.
    return basis === 'rep-increase' ? { text: 'Reps up', tone: 'up' } : null;
  }
  return null;
}

const svg = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4,
  strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
const WhyIcon = {
  up: () => <svg {...svg}><path d="M12 19V5M6 11l6-6 6 6" /></svg>,
  down: () => <svg {...svg}><path d="M12 5v14M6 13l6 6 6-6" /></svg>,
  hold: () => <svg {...svg}><path d="M6 9h12M6 15h12" /></svg>,
  new: () => <svg {...svg}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5" /></svg>,
  check: () => <svg {...svg}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  bolt: () => <svg {...svg}><path d="M13 3L5 13.5h6L10 21l8-10.5h-6L13 3z" /></svg>,
  pause: () => <svg {...svg}><path d="M9 6v12M15 6v12" /></svg>,
  clock: () => <svg {...svg}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>,
  info: () => <svg {...svg} width={15} height={15}><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.6v.1" /></svg>,
  arrow: () => <svg {...svg}><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
};
type RuleIcon = 'check' | 'bolt' | 'pause' | 'clock';

/** The usual progression rules, only when today's target follows them, so the strip never contradicts the reason. */
function whyRules(timed: boolean, bodyweight: boolean, basis?: ProgressionBasis | null): [string, string, RuleIcon][] {
  if (timed) return [['Timed holds', 'Same time every session', 'clock']];
  if (basis && !USUAL_BASES.has(basis)) return [];
  return [
    ['Finish every set', 'Reps go up next time', 'check'],
    ['Top of the rep range', bodyweight ? 'Reps stop there' : 'Weight goes up one step', 'bolt'],
    ['Stop early', bodyweight ? 'Target stays the same' : 'Weight stays the same', 'pause'],
  ];
}

/** Set pills: one per set, a held time with its "s". */
function SetPills({ sets, timed }: { sets: { reps: number }[]; timed: boolean }) {
  return (
    <span className="why-pills" aria-hidden="true">
      {sets.map((set, index) => <b key={index}>{timed ? `${set.reps}s` : set.reps}</b>)}
    </span>
  );
}

export function WhySheet({
  exerciseId,
  exerciseName,
  planned,
  history,
  unit,
  loads = {},
  reason,
  setup = 'home',
  prescription,
  onClose,
}: {
  exerciseId: string;
  exerciseName: string;
  planned: { weight: number; reps: number }[];
  history: WorkoutRecord[];
  unit: Unit;
  loads?: Profile['loads'];
  /** The precise sentence behind the target; Today shows only the coach line. */
  reason?: string;
  /** Today's setup, for "Last time" when there is no prescription (a timed hold). */
  setup?: SetupChoice;
  /** The prescription behind `reason`: "Last time" is its own session, and its rule decides the rule strip. */
  prescription?: Prescription | null;
  onClose: () => void;
}) {
  // The target's own session (it may fall back to home on a today-only setup), so it never disagrees with the reason.
  const last = prescription ? prescription.last : lastExercisePerformance(history, exerciseId, setup);
  const timed = setUnit(exerciseId) === 'seconds';
  const mode = loadModeOf(exerciseId);
  const bodyweight = mode === 'none';
  const when = last ? fmtDate(last.date) : '';
  // The reason's date is the "Last time" date: it reads "Last time: …" so it never passes for today's numbers.
  // Any other wording stays word for word. A number keeps its unit on the same line ("+5 lb" never splits).
  const why = (reason?.startsWith(`${when}: `) ? `Last time: ${reason.slice(when.length + 2)}` : reason)?.replace(/(\d) (kg|lb)\b/g, '$1\u00a0$2');
  // Same figure the reason calls "heaviest" when the sets differ.
  const weights = last?.done.map((set) => set.weight) ?? [];
  const heaviest = weights.length ? Math.max(...weights) : 0;
  const mixed = weights.some((weight) => weight !== weights[0]);
  // A today-only rack that lowered the load breaks "weight stays the same" too.
  const rules = whyRules(timed, bodyweight, prescription?.uncapped !== undefined ? 'rack-top' : prescription?.basis);
  const format = plannedLoad(loads, history, exerciseId, unit);
  const badge = targetBadge(prescription, planned, last?.done ?? [], format, unit, timed);
  // The hero's big figure: the load when there is one, else the reps or the held seconds.
  const todayKg = planned[0]?.weight ?? 0;
  const reps = planned.map((set) => set.reps);
  const evenReps = reps.every((count) => count === reps[0]);
  const repsText = evenReps ? String(reps[0]) : `${Math.min(...reps)}–${Math.max(...reps)}`;
  const modeWord = mode === 'each' ? 'each' : mode === 'total' ? 'total' : '';
  return (
    <Sheet title="How your targets work" onClose={onClose}>
      <section className="why-hero" aria-labelledby="why-target-label">
        <h3 className="why-hero__label" id="why-target-label">Today’s target</h3>
        <p className="why-hero__line">{targetLine(planned, unit, exerciseId, format)}</p>
        {/* A first time's prescription note repeats the line above, so it gets the plain next step instead. */}
        {last
          ? why && <p className="why-hero__reason">{why}</p>
          : <p className="why-hero__reason">Start light and log what you actually lift. Next time, your target comes from that.</p>}
        {planned.length > 0 && (
          <div className="why-hero__metric" aria-hidden="true">
            <span className="why-hero__big">
              <b>{todayKg > 0 ? format(todayKg) : repsText}</b>
              <span>{todayKg > 0 ? <>{unitLabel(unit)}<i>{modeWord}</i></> : timed ? 'sec' : 'reps'}</span>
            </span>
            <span className="why-hero__tiles">
              <span><b>{planned.length}</b>{planned.length === 1 ? 'set' : 'sets'}</span>
              {todayKg > 0 && <span><b>{repsText}</b>{timed ? 'sec' : 'reps'}</span>}
            </span>
          </div>
        )}
        {badge && (
          <span className={`why-badge why-badge--${badge.tone}`} aria-hidden="true">
            {badge.text}{WhyIcon[badge.tone]()}
          </span>
        )}
      </section>

      <section className="why-last" aria-labelledby="why-last-label">
        {last ? (
          <>
            <div className="why-flow">
              <div className="why-card why-card--last">
                <div className="why-card__head">
                  <h3 id="why-last-label">Last time</h3>
                  <span>{when}</span>
                </div>
                <div className="why-card__row">
                  <span className="why-card__key">Sets</span>
                  {last.done.length ? (
                    <span className="why-sets">
                      <span className="sr-only">{last.done.map((set) => set.reps).join(', ')} {timed ? 'seconds' : 'reps'}</span>
                      <SetPills sets={last.done} timed={timed} />
                    </span>
                  ) : <span>None logged</span>}
                </div>
                {last.done.length > 0 && (
                  <div className="why-card__row why-card__row--load">
                    <span className="why-card__key">{mixed ? 'Heaviest weight' : 'Weight'}</span>
                    <span className={`why-card__load${heaviest > 0 ? '' : ' why-card__load--none'}`}>{loggedLoad(heaviest, unit, exerciseId, loads, history)}{heaviest > 0 && mode !== 'none' && <i> {mode}</i>}</span>
                  </div>
                )}
              </div>
              {planned.length > 0 && (
                <>
                  <span className="why-flow__arrow" aria-hidden="true"><WhyIcon.down /></span>
                  <div className="why-card why-card--today" aria-hidden="true">
                    <div className="why-card__head"><span>Today</span></div>
                    <div className="why-card__row"><span className="why-card__key">Sets</span><SetPills sets={planned} timed={timed} /></div>
                    <div className="why-card__row why-card__row--load">
                      <span className="why-card__key">Target</span>
                      <span className={`why-card__load${todayKg > 0 ? '' : ' why-card__load--none'}`}>
                        {todayKg > 0 ? <>{format(todayKg)} {unitLabel(unit)}{modeWord && <i> {modeWord}</i>}</> : 'Bodyweight'}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
            {/* A timed hold keeps its catalog time, so the logged-sets line would not be true for it. */}
            {!timed && (
              <p className="why-note"><WhyIcon.info />
                <span>Only what you logged for <strong>{exerciseName}</strong> sets today’s target, never another exercise.</span>
              </p>
            )}
          </>
        ) : (
          <div className="why-card why-card--empty">
            <h3 id="why-last-label">Last time</h3>
            <p className="why-note why-note--empty"><WhyIcon.new />
              <span>You have not logged <strong>{exerciseName}</strong> yet, so today starts from the plan’s default.</span>
            </p>
          </div>
        )}
      </section>

      {rules.length > 0 && (
        <section className="why-rules" aria-labelledby="why-rules-label">
          <h3 id="why-rules-label">How targets move</h3>
          <dl>
            {rules.map(([condition, outcome, icon]) => (
              <div key={condition} className={`why-rule why-rule--${icon}`}>
                <span className="why-rule__icon" aria-hidden="true">{WhyIcon[icon]()}</span>
                <dt>{condition}</dt>
                <dd>{outcome}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </Sheet>
  );
}

/* ---------------- Exercise actions ---------------- */

type ActionMode = 'menu' | 'instructions' | 'history' | 'remove' | 'set-all' | 'note' | 'suggest';
/** (design P1) The three suggestion choices share one menu row, "How often to suggest it". */
const SUGGEST_IDS: ExerciseActionId[] = ['more', 'less', 'dont-recommend'];

/** Preview body for a profile change; nothing is saved unless Confirm is pressed. */
export function ConfirmChange({
  change,
  onConfirm,
  onCancel,
}: {
  change: ProfileChange;
  onConfirm: (patch: Partial<Profile>) => void;
  onCancel: () => void;
}) {
  return (
    <>
      <p className="sheet-copy">{change.detail}</p>
      <div className="sheet-actions">
        <button className={change.danger ? 'danger' : 'primary'} onClick={() => onConfirm(change.patch)}>
          Confirm
        </button>
        <button className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  );
}

/**
 * The one menu a workout exercise opens. Every row leads somewhere real; a
 * capability that cannot run says why on its own row instead of failing
 * silently when tapped.
 */
export function ExerciseActionsSheet({
  exerciseId,
  exerciseName,
  exerciseIndex,
  exerciseCount,
  planned,
  pending,
  done,
  history,
  unit,
  profile,
  inSession,
  skipped,
  onReplace,
  onSaveProfile,
  onRemoveToday,
  onReturn,
  onClose,
  remaining,
  onSetAll,
  note,
  onSaveNote,
  onLater,
  initialMode = 'menu',
}: {
  exerciseId: string;
  exerciseName: string;
  exerciseIndex: number;
  exerciseCount: number;
  /** The logger's thumbnail opens straight to the demo. */
  initialMode?: 'menu' | 'instructions' | 'history' | 'suggest';
  planned: { weight: number; reps: number }[];
  pending: number;
  done: number;
  history: WorkoutRecord[];
  unit: Unit;
  profile: Profile;
  /** False for Today's preview before Start: there is no session to change yet. */
  inSession: boolean;
  /** Already removed for today (#26); its return path replaces replace/remove. */
  skipped: boolean;
  /** (#432) Absent for an added library row: the planner has nothing to replace it with. */
  onReplace?: () => void;
  onSaveProfile: (patch: Partial<Profile>) => void;
  onRemoveToday: () => void;
  onReturn: () => void;
  onClose: () => void;
  /** The first set not yet logged: what "Set all remaining sets to…" opens with (#306). */
  remaining?: { weight: number; reps: number };
  onSetAll?: (value: { weight: number; reps: number }) => void;
  /** (#372) This session's note on this exercise, if any; saving a blank one removes it. */
  note?: string;
  onSaveNote?: (text: string) => void;
  /** (#380) The logger's More: Later (#369) is the first row, one tap, when the exercise can move behind others. */
  onLater?: () => void;
}) {
  const [mode, setMode] = useState<ActionMode>(initialMode);
  const meta = exerciseById(exerciseId);
  const library = isLibraryId(exerciseId);
  const actions = exerciseActions(pending, done, inSession, skipped, Boolean(note), library);
  const blockedReason = actions.find((action) => action.blockedReason)?.blockedReason;
  const entries = mode === 'history' ? exerciseHistory(history, exerciseId) : [];
  const back = () => setMode('menu');
  // The change is rebuilt from the live profile, so another tab's edit is never overwritten by a stale preview.
  const [ask, setAsk] = useState<((current: Profile) => ProfileChange | null) | null>(null);
  const change = ask?.(profile) ?? null;
  const exercise = { id: exerciseId, name: exerciseName };
  const pref = profile.preferences?.[exerciseId];
  const excluded = profile.exclusions.includes(exerciseId);
  const conflict = conflictChanges(profile, exercise);
  const label = (id: ExerciseActionId, text: string) =>
    id === 'dont-recommend' && excluded ? 'Allow in workouts again' : text;

  const run = (id: ExerciseActionId) => {
    if (id === 'instructions' || id === 'history') setMode(id);
    if (id === 'replace') {
      onClose();
      onReplace?.();
    }
    // Tapping the active choice offers neutral, so more and less never coexist.
    if (id === 'more' || id === 'less')
      setAsk(() => (current: Profile) =>
        preferenceChange(current, exercise, current.preferences?.[exerciseId] === id ? null : id));
    if (id === 'dont-recommend')
      setAsk(() => (current: Profile) =>
        exclusionChange(current, exercise, !current.exclusions.includes(exerciseId)));
    if (id === 'remove-today') setMode('remove');
    if (id === 'set-all') setMode('set-all');
    if (id === 'note') setMode('note');
    if (id === 'return') onReturn();
  };

  return (
    <Sheet
      title={exerciseName}
      subtitle={`Exercise ${exerciseIndex + 1} of ${exerciseCount}, ${setsLine(planned, unit, exerciseId, plannedLoad(profile.loads, history, exerciseId, unit))}`}
      onClose={onClose}
    >
      {change && (
        <>
          <p className="sheet-copy">
            <strong>{change.title}</strong>
          </p>
          <ConfirmChange
            change={change}
            onConfirm={onSaveProfile}
            onCancel={() => setAsk(null)}
          />
        </>
      )}

      {mode === 'menu' && !change && (
        <div className="sheet-menu">
          {conflict && pref && (
            <div className="note-card" role="status">
              Excluded and marked {PREF_LABEL[pref].toLowerCase()}. The exclusion wins until you pick one.
              <div className="sheet-actions" style={{ marginTop: 12 }}>
                <button className="secondary" onClick={() => setAsk(() => (current: Profile) => conflictChanges(current, exercise)?.keepExclusion ?? null)}>
                  Keep exclusion
                </button>
                <button className="secondary" onClick={() => setAsk(() => (current: Profile) => conflictChanges(current, exercise)?.keepPreference ?? null)}>
                  Keep {PREF_LABEL[pref].toLowerCase()}
                </button>
              </div>
            </div>
          )}
          {onLater && (
            <button className="context-row sheet-menu__row" onClick={onLater}>
              <span>Do this exercise later</span>
              <Icon name="schedule" size={18} />
            </button>
          )}
          {actions.map((action) => {
            if (SUGGEST_IDS.includes(action.id)) {
              return action.id === actions.find((item) => SUGGEST_IDS.includes(item.id))?.id ? (
                <button key="suggest" className="context-row sheet-menu__row" onClick={() => setMode('suggest')}>
                  <span>How often to suggest it</span>
                  <Icon name="chevron_right" size={18} />
                </button>
              ) : null;
            }
            return (
              <button
                key={action.id}
                className={`context-row sheet-menu__row${action.id === 'remove-today' ? ' is-danger' : ''}`}
                onClick={() => run(action.id)}
                disabled={Boolean(action.blockedReason)}
                aria-describedby={action.blockedReason ? 'why-blocked' : undefined}
              >
                <span>{action.label}</span>
                {action.blockedReason ? <LockIcon size={18} /> : <Icon name="chevron_right" size={18} />}
              </button>
            );
          })}
          {/* Replace and remove share one reason, so it is stated once. */}
          {blockedReason && (
            <p className="data-note" id="why-blocked">
              {blockedReason}
            </p>
          )}
          {excluded && !conflict && (
            <p className="data-note" role="status">
              {exerciseName} is excluded from future workouts.
            </p>
          )}
        </div>
      )}

      {mode === 'suggest' && !change && (
        <div className="sheet-menu">
          {actions.filter((action) => SUGGEST_IDS.includes(action.id)).map((action) => {
            const on = action.id === pref;
            return (
              <button
                key={action.id}
                className="context-row sheet-menu__row"
                onClick={() => run(action.id)}
                disabled={Boolean(action.blockedReason)}
                aria-describedby={action.blockedReason ? 'why-blocked' : undefined}
                aria-pressed={action.id === 'more' || action.id === 'less' ? on : undefined}
              >
                <span>{label(action.id, action.label)}</span>
                {action.blockedReason ? <LockIcon size={18} /> : <Icon name={on ? 'check' : 'chevron_right'} size={18} />}
              </button>
            );
          })}
          <div className="sheet-actions">
            <button className="secondary" onClick={back}>
              Back to actions
            </button>
          </div>
        </div>
      )}

      {mode === 'instructions' && library && (
        <>
          {/* (#432) A library row is text only: no demo, so nothing is announced as one. */}
          <div style={{ marginTop: 4 }}>
            <LibrarySteps id={exerciseId} />
          </div>
          <div className="sheet-actions">
            <button className="secondary" onClick={back}>
              Back to actions
            </button>
          </div>
        </>
      )}

      {mode === 'instructions' && !library && (
        <>
          <Demo exerciseId={exerciseId} name={exerciseName} className="lib-photo" fallbackLabel="No photo yet" />
          <p className="lib-instructions" style={{ marginTop: 12 }}>
            {meta?.instructions ?? 'No written instructions are recorded for this movement yet.'}
          </p>
          <div className="sheet-actions">
            <button className="secondary" onClick={back}>
              Back to actions
            </button>
          </div>
        </>
      )}

      {mode === 'history' && (
        <>
          <p className="sheet-copy">
            Only sets you actually recorded for {exerciseName}. Other variants keep their own
            records.
          </p>
          {entries.length === 0 && (
            <p className="note-card" style={{ marginTop: 12 }}>
              No sets recorded for {exerciseName} yet. Nothing is filled in from another exercise.
            </p>
          )}
          <div style={{ marginTop: entries.length === 0 ? 0 : 12 }}>
            {entries.map((entry, index) => (
              // One workout can hold the same exercise twice (swap-back), so the index keeps keys unique.
              <div className="context-row" key={`${entry.workoutId}-${index}`}>
                <span>
                  {new Date(entry.date).toLocaleDateString()}
                  {entry.completedEarly ? ' · finished early' : ''}
                </span>
                <span>
                  {entry.sets
                    .map(
                      (set) =>
                        `${setText(exerciseId, set.reps)}${
                          set.weight > 0
                            ? ` @ ${plannedLoad(profile.loads, history, exerciseId, unit)(set.weight)} ${unitLabel(unit)}${
                                loadModeOf(exerciseId) === 'each' ? ' each' : ''
                              }`
                            : ''
                        }`,
                    )
                    .join(' · ')}
                </span>
              </div>
            ))}
          </div>
          <div className="sheet-actions">
            <button className="secondary" onClick={back}>
              Back to actions
            </button>
          </div>
        </>
      )}

      {mode === 'set-all' && (
        <SetAllForm exerciseId={exerciseId} pending={pending} unit={unit} start={remaining ?? planned[0] ?? { weight: 0, reps: 10 }}
          onApply={(value) => { onClose(); onSetAll?.(value); }} onBack={back} />
      )}

      {mode === 'note' && (
        <NoteForm exerciseName={exerciseName} start={note ?? ''}
          onSave={(text) => { onClose(); onSaveNote?.(text); }} onBack={back} />
      )}

      {mode === 'remove' && (
        <>
          <p className="sheet-copy">
            Remove the remaining {pending} {pending === 1 ? 'set' : 'sets'} of{' '}
            <strong>{exerciseName}</strong> from today? Sets you already logged stay, and Return to
            exercise brings the rest back before you finish. This does not become a permanent
            exclusion and does not end the session.
          </p>
          <div className="sheet-actions">
            <button className="danger" onClick={onRemoveToday}>
              Remove from today's workout
            </button>
            <button className="secondary" onClick={back}>
              Keep it in today's workout
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

/** (#372) One line of plain text for next time. Blank removes the note. */
function NoteForm({ exerciseName, start, onSave, onBack }: {
  exerciseName: string;
  start: string;
  onSave: (text: string) => void;
  onBack: () => void;
}) {
  const [text, setText] = useState(start);
  return (
    <div className="note-form" role="group" aria-label="Note for next time">
      <p className="sheet-copy">
        A short note for next time, like a seat or pin setting. It shows under {exerciseName} the next time you do it.
      </p>
      <div className="aw-field">
        <label className="aw-field__label" htmlFor="exercise-note">Note</label>
        <input id="exercise-note" type="text" value={text} maxLength={MAX_NOTE} autoComplete="off" enterKeyHint="done"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) onSave(text); }} />
      </div>
      <div className="sheet-actions">
        <button className="primary" onClick={() => onSave(text)}>
          {text.trim() === '' && start !== '' ? 'Remove note' : 'Save note'}
        </button>
        <button className="secondary" onClick={onBack}>
          Back to actions
        </button>
      </div>
    </div>
  );
}

/** "Set all remaining sets to…" (#306): one weight and one reps value for every set not yet logged. */
function SetAllForm({ exerciseId, pending, unit, start, onApply, onBack }: {
  exerciseId: string;
  pending: number;
  unit: Unit;
  start: { weight: number; reps: number };
  onApply: (value: { weight: number; reps: number }) => void;
  onBack: () => void;
}) {
  const mode = loadModeOf(exerciseId);
  const seconds = setUnit(exerciseId) === 'seconds';
  const [weightText, setWeightText] = useState(calibrationInputValue(start.weight, unit));
  const [reps, setReps] = useState(start.reps);
  const typed = Number(weightText);
  const kg = mode === 'none' ? 0 : weightText === '' || !Number.isFinite(typed) || typed < 0 ? null : toKg(typed, unit);
  const tooHeavy = kg !== null && overLoadLimit([kg]);
  // A loaded movement can't be logged at 0, so it can't be set to 0 for every remaining set either.
  const ready = kg !== null && !tooHeavy && !(kg <= 0 && needsLoad(exerciseId)) && reps > 0 && reps <= repsCap(seconds);
  const loadLabel = `Weight (${unitLabel(unit)}${mode === 'each' ? ' each' : mode === 'total' ? ' total' : ''})`;
  return (
    <div className="set-all" role="group" aria-label="Set all remaining sets">
      <p className="sheet-copy">
        Every set not yet logged ({pending}) takes these values. Logged sets stay as they are.
      </p>
      {mode !== 'none' && (
        <div className="aw-field">
          <span className="aw-field__label" aria-hidden="true"><span>{loadLabel}</span></span>
          <input type="number" min="0" step="any" inputMode="decimal" aria-label={loadLabel} aria-invalid={tooHeavy || undefined}
            value={weightText} onChange={(event) => setWeightText(event.target.value)} />
          {tooHeavy && <span className="error-text" role="alert">{loadLimitMessage(unit)}</span>}
        </div>
      )}
      <div className="reps-field">
        <div className="reps-field__label">{seconds ? 'Seconds' : 'Reps'}</div>
        <div className="stepper">
          <button onClick={() => setReps((value) => Math.max(1, value - 1))} aria-label={seconds ? 'Decrease seconds' : 'Decrease reps'}>
            <Icon name="remove" size={20} />
          </button>
          <output aria-live="polite">{reps}</output>
          <button onClick={() => setReps((value) => Math.min(repsCap(seconds), value + 1))} disabled={reps >= repsCap(seconds)}
            aria-label={seconds ? 'Increase seconds' : 'Increase reps'}>
            <Icon name="add" size={20} />
          </button>
        </div>
      </div>
      <div className="sheet-actions">
        <button className="primary" disabled={!ready} onClick={() => kg !== null && onApply({ weight: kg, reps })}>
          Apply to {pending} {pending === 1 ? 'set' : 'sets'}
        </button>
        <button className="secondary" onClick={onBack}>
          Back to actions
        </button>
      </div>
    </div>
  );
}

/* ---------------- Day preview ---------------- */

export function DaySheet({
  name,
  minutes,
  approx = false,
  exercises,
  pairs = [],
  unit,
  history = [],
  loads = {},
  onStart,
  startLabel = 'Start workout',
  onClose,
}: {
  name: string;
  minutes: number;
  /** The work falls short of the length asked for: "≈15 min", as Plan and Today show it. */
  approx?: boolean;
  exercises: WorkoutExercise[];
  /** (#88) Supersets as index pairs, side by side in `exercises`: shown in one bracket. */
  pairs?: [number, number][];
  unit: Unit;
  history?: WorkoutRecord[];
  loads?: Profile['loads'];
  /** Today's Preview: start through the app's one validated start. */
  onStart?: () => void;
  /** (batch1-5) "Resume workout" when one is open; the start button's label. */
  startLabel?: string;
  onClose: () => void;
}) {
  return (
    <Sheet title={name} onClose={onClose}>
      <p className="sheet-copy">
        {approx ? '≈' : ''}{minutes} min · {exercises.length}{' '}
        {exercises.length === 1 ? 'exercise' : 'exercises'} ·{' '}
        {exercises.reduce((sum, exercise) => sum + exercise.planned.length, 0)} sets
      </p>

      <div style={{ marginTop: 14 }}>
        {exercises.map((exercise, index) => {
          const row = (entry: WorkoutExercise, at: number) => (
            <div className="day-row" key={`${entry.exerciseId}-${at}`}>
              <Demo exerciseId={entry.exerciseId} name={entry.name} className="row-photo" fallbackLabel="No photo yet" />
              <span className="row-body">
                <strong className="row-name">{entry.name}</strong>
                <span className="row-meta">
                  {setsLine(entry.planned, unit, entry.exerciseId, plannedLoad(loads, history, entry.exerciseId, unit))}
                </span>
              </span>
            </div>
          );
          const partner = partnerOf(pairs, index);
          if (partner === undefined) return row(exercise, index);
          // (#88) A pair is listed once, at its first exercise, in a bracket that says how it runs.
          if (partner < index) return null;
          const rounds = Math.min(exercise.planned.length, exercises[partner].planned.length);
          return (
            <div className="ss-group" key={`pair-${index}`} role="group" aria-label={`Superset: ${exercise.name} and ${exercises[partner].name}`}>
              <p className="ss-group__label">Superset · {rounds} {rounds === 1 ? 'round' : 'rounds'}, back to back</p>
              {row(exercise, index)}
              {row(exercises[partner], partner)}
            </div>
          );
        })}
      </div>

      <p className="data-note">Built from your equipment and history.</p>

      {/* (design P1) No second Close: the X at the top and a swipe down already close the sheet. */}
      {onStart && (
        <div className="sheet-actions">
          <button className="primary" onClick={onStart} disabled={exercises.length === 0}>
            {startLabel}
          </button>
        </div>
      )}
    </Sheet>
  );
}

/* ---------------- Finish ---------------- */

export function FinishSheet({
  done,
  total,
  onSave,
  onContinue,
  onDiscard,
  onClose,
  nextName,
  onSkip,
}: {
  done: number;
  total: number;
  onSave: () => void;
  onContinue: () => void;
  onDiscard: () => void;
  onClose: () => void;
  /** The day after this session's in the plan (#184); absent for a described day. */
  nextName?: string;
  /** Close the empty session and move the plan on to the next day, recorded as a skip. */
  onSkip?: () => void;
}) {
  // Nothing logged: nothing to save, so the sheet ends the workout and asks only whether the plan
  // moves on (#184). (#397) Every exit says it ends the workout; "Keep Push for next time" read as a skip.
  if (done === 0) {
    const skip = Boolean(onSkip && nextName);
    return (
      <Sheet title="End this workout?" onClose={onClose}>
        <p className="sheet-copy">No sets logged, so nothing is saved.</p>
        <div className="sheet-actions">
          <button className="primary" onClick={onDiscard}>
            End workout
          </button>
          {skip && (
            <button className="secondary" onClick={onSkip}>
              End and skip to {nextName}
            </button>
          )}
          <button className="link-btn" style={{ alignSelf: 'center' }} onClick={onContinue}>
            Keep going
          </button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title="Finish your session?" onClose={onClose}>
      <h3 style={{ fontSize: 24, letterSpacing: '-0.03em' }}>
        {done} of {total} sets logged.
      </h3>
      <p className="sheet-copy" style={{ marginTop: 10 }}>
        Only completed sets enter your history. Unfinished work won’t become catch-up debt.
      </p>

      <div className="sheet-actions">
        <button className="primary" onClick={onSave}>
          Save completed work
        </button>
        <button className="secondary" onClick={onContinue}>
          Continue workout
        </button>
        <button className="link-btn" style={{ color: 'var(--danger)', alignSelf: 'center' }} onClick={onDiscard}>
          Discard this session
        </button>
      </div>
    </Sheet>
  );
}

/* ---------------- Destructive confirm ---------------- */

/**
 * The in-app confirm for an action that takes something away (#19, #137); never window.confirm.
 * Button order in every sheet: the action the sheet is for first, the way out (Cancel, Keep, Close, Back) below.
 * Cancel and the close control change nothing.
 */
export function ConfirmSheet({
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Sheet title={title} onClose={onCancel}>
      <p className="sheet-copy">{children}</p>
      <div className="sheet-actions">
        <button className="danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
        <button className="secondary" onClick={onCancel}>
          {cancelLabel}
        </button>
      </div>
    </Sheet>
  );
}

/* ---------------- Start over (#263) ---------------- */

/**
 * The honest "log out" for an app with no sign-in: erase this browser's data
 * and land on first launch. Backing up comes first; erasing without one takes
 * a second confirm, and an open workout blocks it.
 */
export function StartOverSheet({
  sessionOpen,
  lastBackupAt,
  onBackup,
  onErase,
  onClose,
}: {
  sessionOpen: boolean;
  lastBackupAt?: string;
  /** The #225 backup flow; resolves to whether a file left the app and the message it showed, if any. */
  onBackup: () => Promise<{ ok: boolean; message: string | null }>;
  /** Erase and restart; only a failure comes back, and it is shown here. */
  onErase: () => { ok: true } | { ok: false; error: string };
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  // A backup made in this sheet: the erase no longer says "without a backup".
  const [backedUp, setBackedUp] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backup = async () => {
    const result = await onBackup();
    // A cancel or failure says so here and erases nothing (#292).
    setBackupStatus(startOverBackupNote(result));
    if (result.ok) setBackedUp(true);
  };
  const erase = () => {
    const result = onErase();
    if (!result.ok) setError(result.error);
  };

  if (confirming) {
    return (
      <Sheet key="confirm" title="Erase everything?" onClose={onClose}>
        <p className="sheet-copy">
          {backedUp ? 'Your' : 'Without a backup, your'} plan, every logged workout, your preferences and your backup
          date leave this browser for good. This can't be undone.
        </p>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="sheet-actions">
          <button className="danger" onClick={erase}>
            Erase everything
          </button>
          <button className="secondary" onClick={() => setConfirming(false)}>
            Keep my data
          </button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet key="choose" title="Erase everything on this phone?" onClose={onClose}>
      <p className="sheet-copy">
        This deletes your plan, every logged workout and your settings, then opens the app as new. A backup file
        you already saved is safe: you can restore it after setup.
      </p>
      <p className="settings-row__note" style={{ marginTop: 10 }}>
        {lastBackupLine(lastBackupAt)}
      </p>
      {backupStatus && (
        <p className="settings-row__note" role="status" style={{ marginTop: 4 }}>
          {backupStatus}
        </p>
      )}
      {sessionOpen && (
        <p className="note-card" role="note" style={{ marginTop: 12 }}>
          {START_OVER_BLOCKED}
        </p>
      )}
      <div className="sheet-actions">
        <button className="primary" onClick={backup}>
          Back up first
        </button>
        {!sessionOpen && (
          <button className="danger" onClick={() => setConfirming(true)}>
            {backedUp ? "Erase this phone's data" : 'Erase without a backup'}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ---------------- Progress backup (#293) ---------------- */

/**
 * The Progress download icon asks first. Back up now runs the same backup as
 * Settings (Share sheet, else a download); a backup that left the app closes
 * the sheet, a cancel leaves it open and records nothing, a failure says why here.
 */
/** (#307) The first "Share" in a step carries the Share glyph, so the button is easy to find. */
function WithShareIcon({ text }: { text: string }) {
  const at = text.indexOf('Share');
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <strong className="install-step__share">
        Share <ShareIcon />
      </strong>
      {text.slice(at + 'Share'.length)}
    </>
  );
}

/**
 * (#307) Install on this phone: numbered steps with live state. On iOS with workouts, back up first
 * (the step ticks once a backup leaves the app), add to the Home Screen, then restore in the new app.
 */
export function InstallSheet({
  guide,
  workouts,
  onBackup,
  onClose,
}: {
  guide: InstallGuide;
  /** Completed workouts; with none there is nothing to carry across. */
  workouts: number;
  onBackup: () => Promise<{ ok: boolean; message: string | null }>;
  onClose: () => void;
}) {
  const [backedUp, setBackedUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backup = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await onBackup();
    setBusy(false);
    if (result.ok) setBackedUp(true);
    else if (result.message) setError(result.message);
  };
  const steps = installSteps(guide, workouts);

  return (
    <Sheet title="Install on this phone" subtitle={guide.title} onClose={onClose}>
      <ol className="install-steps">
        {steps.map((step, index) => {
          const done = step.key === 'backup' && backedUp;
          return (
            <li key={step.key} className={`install-step${done ? ' install-step--done' : ''}`}>
              <span className="install-step__num" aria-hidden="true">
                {done ? <CheckIcon size={16} /> : steps.length > 1 ? index + 1 : <PhoneIcon />}
              </span>
              <div className="install-step__body">
                <p>{done ? 'Backed up.' : <WithShareIcon text={step.text} />}</p>
                {step.key === 'backup' && !done && (
                  <button className="feasibility__alt" onClick={backup} disabled={busy}>
                    Back up now
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="sheet-actions">
        <button className="primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Sheet>
  );
}

export function BackupSheet({
  workouts,
  lastBackupAt,
  onBackup,
  onClose,
}: {
  /** Completed workouts the file will hold. */
  workouts: number;
  /** (#477) Shown next to the count, so this sheet answers "when did I last back up" on its own. */
  lastBackupAt?: string;
  onBackup: () => Promise<{ ok: boolean; message: string | null }>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const backup = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await onBackup();
    setBusy(false);
    if (result.ok) onClose();
    else if (result.message) setError(result.message);
  };

  return (
    <Sheet title="Back up your workouts?" onClose={onClose}>
      {workouts === 0 ? (
        <p className="sheet-copy">Nothing to back up yet.</p>
      ) : (
        <>
          <p className="sheet-copy">
            Saves a file with your {workouts} {workouts === 1 ? 'workout' : 'workouts'} and settings. Keep it somewhere
            safe: Files, iCloud, Drive or email. You'll need it to restore on another phone.
          </p>
          <p className="settings-row__note" style={{ marginTop: 6 }}>
            {lastBackupLine(lastBackupAt)}
          </p>
          {error && <p className="error-text" role="alert">{error}</p>}
          <div className="sheet-actions">
            <button className="primary" onClick={backup} disabled={busy}>
              Back up now
            </button>
            <button className="secondary" onClick={onClose}>
              Not now
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}

/* ---------------- Swap exercise ---------------- */

export function SwapSheet({
  currentName,
  options,
  onPick,
  onClose,
}: {
  currentName: string;
  options: { id: string; name: string; meta: string }[];
  onPick: (exerciseId: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={`Replace ${currentName}`} onClose={onClose}>
      <p className="sheet-copy">Sets you logged stay. Only the sets left change.</p>
      <div style={{ marginTop: 14 }}>
        {options.length === 0 && (
          <p className="note-card">No other exercise trains the same pattern with your equipment.</p>
        )}
        {options.map((option) => (
          // Name and meta keep one line each; a row too narrow for both puts the meta under the name (#136).
          <button key={option.id} className="context-row" style={{ width: '100%', textAlign: 'left', flexWrap: 'wrap', rowGap: 2, whiteSpace: 'nowrap' }} onClick={(event) => {
            // A double tap on the menu can land its second click on this newly opened option.
            if (event.detail <= 1) onPick(option.id);
          }}>
            {/* (design P1) The name reads first; gear and muscles are quieter. */}
            <span className="swap-row__name">{option.name}</span>
            <span className="swap-row__meta">{option.meta.replaceAll(' · ', ', ')}</span>
          </button>
        ))}
      </div>
      <div className="sheet-actions">
        <button className="secondary" onClick={onClose}>
          Keep {currentName}
        </button>
      </div>
    </Sheet>
  );
}

/* ---------------- Settings ---------------- */

interface SettingsProps {
  profile: Profile;
  onChange: (patch: Partial<Profile>) => void;
  /** (#225) Share the backup file, or download it where sharing files is unsupported. */
  onBackup: () => void;
  onRestore: (file: File | undefined) => void;
  /** (#263) Open the Start over sheet. */
  onStartOver: () => void;
  /** (#307) Open the Install on this phone sheet. */
  onInstall?: () => void;
  /** (#255) Open the Send feedback sheet. */
  onFeedback?: () => void;
  onClose: () => void;
  storageNote: string;
  /** (S10, #517) The Reminders group, after Training; App owns its state. */
  reminders?: ReactNode;
  /** (Nutrition P1) The Nutrition group, after Reminders. */
  nutrition?: ReactNode;
}

export function SettingsSheet({
  profile,
  onChange,
  onBackup,
  onRestore,
  onStartOver,
  onInstall,
  onFeedback,
  onClose,
  storageNote,
  reminders,
  nutrition,
}: SettingsProps) {
  // How to keep the app on this phone; nothing once installed or on desktop (#214, #307).
  const install = useMemo(() => (typeof window === 'undefined' ? null : installGuide(currentDevice())), []);
  const unit = unitOf(profile);
  const [name, setName] = useState(profile.name ?? '');
  const [loadsText, setLoadsText] = useState(() => loadsInputText(profile.loads.Dumbbell, unit));
  const [textUnit, setTextUnit] = useState(unit);
  const [loadsRefused, setLoadsRefused] = useState(false);
  const minutes = profile.sessionMinutes ?? 35;
  // (#510) Device-local, like the install note: never in the profile, backup or a sync.
  const [restCue, setRestCue] = useState<RestCueMode>(() => readRestCueMode());
  const [themePref, setThemePref] = useState<ThemePref>(() => readThemePref());
  const vibrates = typeof navigator !== 'undefined' && canVibrate();
  const cueModes: { mode: RestCueMode; label: string }[] = [
    { mode: 'sound', label: 'Sound' },
    ...(vibrates || restCue === 'vibrate' ? [{ mode: 'vibrate' as const, label: 'Vibrate' }] : []),
    { mode: 'off', label: 'Off' },
  ];
  // (#253) About opens over Settings in place; back from Send feedback it opens again (lib/about).
  const [aboutOpen, setAboutOpen] = useState(returnsToAbout);
  // (#357) My gym opens over Settings in place, like About; back returns here.
  const [gymOpen, setGymOpen] = useState(false);
  useEffect(() => clearReturnToAbout(), []);

  // The text is in textUnit; on a unit switch, re-read the stored kg instead of converting the typed text.
  if (textUnit !== unit) {
    setTextUnit(unit);
    setLoadsText(loadsInputText(profile.loads.Dumbbell, unit));
  }

  /** Saved inventory: future workouts only, never a frozen active session. */
  const saveLoads = () => {
    // A load above the limit keeps the text so it can be fixed; nothing is saved (#101).
    const tooHeavy = overLoadLimit(parseLoads(loadsText, unit, profile.loads.Dumbbell));
    setLoadsRefused(tooHeavy);
    if (tooHeavy) return;
    const patch = dumbbellLoadsPatch(loadsText, profile);
    if (patch) onChange(patch);
    else setLoadsText(loadsInputText(profile.loads.Dumbbell, unit));
  };

  const toggle = <T extends string>(list: T[], item: T, key: 'equipment' | 'support') => {
    const next = list.includes(item) ? list.filter((value) => value !== item) : [...list, item];
    onChange({ [key]: next } as Partial<Profile>);
  };

  const chips = <T extends string>(options: readonly T[], list: T[], key: 'equipment' | 'support', label: string) => (
    <div className="settings-chips" role="group" aria-label={label}>
      {options.map((item) => (
        <button
          key={item}
          className={`chip ${list.includes(item) ? 'on' : ''}`}
          aria-pressed={list.includes(item)}
          onClick={() => toggle(list, item, key)}
        >
          {item}
        </button>
      ))}
    </div>
  );

  if (gymOpen) {
    return (
      <MyGymSheet
        profile={profile}
        onSave={(items) => {
          onChange(gymPatch(items, profile));
          setGymOpen(false);
        }}
        onClose={() => setGymOpen(false)}
      />
    );
  }

  if (aboutOpen) {
    return (
      <AboutSheet
        onFeedback={
          onFeedback &&
          (() => {
            markReturnToAbout();
            onFeedback();
          })
        }
        onClose={() => setAboutOpen(false)}
      />
    );
  }

  return (
    <Sheet title="Training settings" onClose={onClose} variant="settings">
      <div className="glass-scope settings">
        {/* (design 17) No name heading here: it opened erase-everything. Start over lives only in the danger zone. */}
        <section className="settings-group" aria-labelledby="settings-profile">
          <h3 className="settings-group__title" id="settings-profile">
            Profile
          </h3>
          <div className="settings-card">
            <div className="settings-row">
              <label htmlFor="profile-name">Name</label>
              <input
                id="profile-name"
                className="search"
                placeholder="Optional"
                value={name}
                maxLength={40}
                autoComplete="given-name"
                onChange={(event) => setName(event.target.value)}
                onBlur={() => onChange({ name: name.trim() || 'Athlete' })}
              />
            </div>
            <div className="settings-row">
              <span id="units-label">Units</span>
              <div className="unit-toggle" role="group" aria-labelledby="units-label">
                <button className={unit === 'kg' ? 'on' : ''} aria-pressed={unit === 'kg'} onClick={() => onChange({ unit: 'kg' })}>
                  kg
                </button>
                <button className={unit === 'lb' ? 'on' : ''} aria-pressed={unit === 'lb'} onClick={() => onChange({ unit: 'lb' })}>
                  lb
                </button>
              </div>
            </div>
            {/* (#484) Appearance: a device preference, stored like the rest-over cue, never in the backup. */}
            <div className="settings-row settings-row--stack">
              <div className="settings-row__line settings-row__line--wrap">
                <span id="appearance-label">Appearance</span>
                <div className="unit-toggle unit-toggle--three" role="group" aria-labelledby="appearance-label" aria-describedby="appearance-note">
                  {(['system', 'light', 'dark'] as const).map((pref) => (
                    <button key={pref} className={themePref === pref ? 'on' : ''} aria-pressed={themePref === pref}
                      onClick={() => {
                        writeThemePref(pref);
                        applyStoredTheme(pref);
                        setThemePref(pref);
                      }}>
                      {pref === 'system' ? 'System' : pref === 'light' ? 'Light' : 'Dark'}
                    </button>
                  ))}
                </div>
              </div>
              <p className="settings-row__note" id="appearance-note">System follows your phone's setting.</p>
            </div>
          </div>
        </section>

        <section className="settings-group" aria-labelledby="settings-training">
          <h3 className="settings-group__title" id="settings-training">
            Training
          </h3>
          <div className="settings-card">
            <div className="settings-row settings-row--stack">
              <div className="settings-row__line">
                <label htmlFor="session-minutes">Session length</label>
                <output htmlFor="session-minutes" className="settings-row__value">
                  {minutes} min
                </output>
              </div>
              <input
                id="session-minutes"
                className="glass-range"
                type="range"
                min={15}
                max={90}
                step={5}
                value={minutes}
                style={{ ['--fill' as string]: `${((minutes - 15) / 75) * 100}%` }}
                onChange={(event) => onChange({ sessionMinutes: Number(event.target.value) })}
              />
            </div>
            <div className="settings-row">
              <label htmlFor="goal-select">Goal</label>
              <select
                id="goal-select"
                className="select"
                value={profile.goal}
                onChange={(event) => onChange({ goal: event.target.value as Profile['goal'] })}
              >
                {['Build Muscle', 'Lose Fat', 'Get Stronger', 'General Fitness'].map((goal) => (
                  <option key={goal} value={goal}>
                    {goal}
                  </option>
                ))}
              </select>
            </div>
            {/* (#88) Supersets: absent means On; only Off is a choice the lifter makes. */}
            <div className="settings-row settings-row--stack">
              <div className="settings-row__line">
                <span id="pair-label">Pair exercises to save time</span>
                <div className="unit-toggle" role="group" aria-labelledby="pair-label" aria-describedby="pair-note">
                  <button className={profile.pairExercises !== false ? 'on' : ''} aria-pressed={profile.pairExercises !== false}
                    onClick={() => onChange({ pairExercises: true })}>
                    On
                  </button>
                  <button className={profile.pairExercises === false ? 'on' : ''} aria-pressed={profile.pairExercises === false}
                    onClick={() => onChange({ pairExercises: false })}>
                    Off
                  </button>
                </div>
              </div>
              <p className="settings-row__note" id="pair-note">
                {profile.experience === 'Beginner'
                  ? 'Starts once you move past Beginner: straight sets build technique first.'
                  : 'On days of 45 min or less, two accessories alternate set by set with a short switch.'}
              </p>
            </div>
            {/* (#510) How rest ends on this phone. Sound plays a test chime so the level can be checked. */}
            <div className="settings-row settings-row--stack">
              <div className="settings-row__line settings-row__line--wrap">
                <span id="rest-cue-label">Rest-over cue</span>
                <div className="unit-toggle" role="group" aria-labelledby="rest-cue-label" aria-describedby="rest-cue-note">
                  {cueModes.map(({ mode, label }) => (
                    <button key={mode} className={restCue === mode ? 'on' : ''} aria-pressed={restCue === mode}
                      onClick={() => {
                        writeRestCueMode(mode);
                        setRestCue(mode);
                        if (mode === 'sound') previewRestCue();
                      }}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="settings-row__note" id="rest-cue-note">
                {restCue === 'off'
                  ? 'Rest ends with a "Rest over" bar only.'
                  : restCue === 'vibrate'
                    ? 'A vibration and a "Rest over" bar.'
                    : 'A two-note chime and a "Rest over" bar. Your music keeps playing.'}
              </p>
            </div>
          </div>
        </section>

        {reminders}
        {nutrition}

        <section className="settings-group" aria-labelledby="settings-equipment">
          <h3 className="settings-group__title" id="settings-equipment">
            Equipment
          </h3>
          <div className="settings-card">
            {showsMyGym(profile) && (
              <div className="settings-row settings-row--stack my-gym-row">
                <div className="settings-row__line">
                  <span id="my-gym-label">My gym</span>
                  <button className="text-action text-action--lime" aria-describedby="my-gym-note" onClick={() => setGymOpen(true)}>
                    {profile.gymItems ? 'Edit my gym' : 'Set up my gym'}
                  </button>
                </div>
                <p className="settings-row__note" id="my-gym-note">{gymSummary(profile)}</p>
              </div>
            )}
            <div className="settings-row settings-row--stack">
              <span>Primary</span>
              {chips(EQUIPMENT_OPTIONS, profile.equipment, 'equipment', 'Primary equipment')}
            </div>
            <div className="settings-row settings-row--stack">
              <label htmlFor="profile-loads">Dumbbells you own ({unitLabel(unit)}, per hand)</label>
              <input
                id="profile-loads"
                className="search"
                inputMode="decimal"
                value={loadsText}
                onChange={(event) => setLoadsText(event.target.value)}
                onBlur={saveLoads}
                placeholder={unit === 'lb' ? 'e.g. 15, 25, 35 lb' : 'e.g. 10, 15, 20 kg'}
                aria-describedby="profile-loads-note"
                aria-invalid={loadsRefused || undefined}
              />
              <p className="settings-row__note" id="profile-loads-note">
                Used by future workouts. Leave blank at a gym; you can always type another weight.
              </p>
              {loadsRefused && <p className="error-text" role="alert">{loadLimitMessage(unit)}</p>}
            </div>
            <div className="settings-row settings-row--stack">
              <span>Support</span>
              {chips(SUPPORT_OPTIONS, profile.support, 'support', 'Support equipment')}
            </div>
          </div>
        </section>

        <section className="settings-group" aria-labelledby="settings-data">
          <h3 className="settings-group__title" id="settings-data">
            Data
          </h3>
          <div className="settings-card">
            <button className="settings-row settings-row--action" onClick={onBackup}>
              Back up now
            </button>
            <label className="settings-row settings-row--action">
              Restore from backup
              <input
                type="file"
                accept="application/json,.json"
                className="settings-row__file"
                onChange={(event) => {
                  onRestore(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
            </label>
          </div>
          <p className="settings-group__foot">{storageNote}</p>
          <div className="settings-card settings-lock">
            <LockIcon />
            <div>
              <strong>This browser is the only copy.</strong>
              <p>There is no account or cloud sync. Back up now saves a copy outside this browser, through the Share sheet or a download. Do it weekly and before clearing site data or changing devices.</p>
            </div>
          </div>
          {install && onInstall && (
            <div className="settings-card settings-lock" role="note">
              <PhoneIcon />
              <div>
                <strong>{install.title}</strong>
                <p>It keeps your workouts safe and opens like an app.</p>
                <button className="feasibility__alt settings-install" onClick={onInstall}>
                  Install on this phone
                </button>
              </div>
            </div>
          )}
        </section>

        {onFeedback && (
          <section className="settings-group" aria-labelledby="settings-feedback">
            <h3 className="settings-group__title" id="settings-feedback">
              Feedback
            </h3>
            <div className="settings-card">
              <button className="settings-row settings-row--action settings-row--stack" style={{ gap: 2 }} onClick={onFeedback}>
                <span>Send feedback</span>
                <span className="settings-row__note">Tell the Home Strength team what works and what doesn't.</span>
              </button>
            </div>
          </section>
        )}

        <section className="settings-group" aria-labelledby="settings-about">
          <h3 className="settings-group__title" id="settings-about">
            About
          </h3>
          <div className="settings-card">
            <p className="settings-row settings-row__note">{SAFETY_NOTICE}</p>
            <button className="settings-row settings-row--action" onClick={() => setAboutOpen(true)}>
              About Home Strength
            </button>
          </div>
        </section>

        {/* (#324) Erasing everything is the last thing in Settings, not the first. */}
        <section className="settings-group" aria-labelledby="settings-danger">
          <h3 className="settings-group__title" id="settings-danger">
            Danger zone
          </h3>
          <div className="settings-card">
            <button className="settings-row settings-row--action settings-row--stack" style={{ gap: 2 }} onClick={onStartOver}>
              <span style={{ color: 'var(--danger)' }}>Start over on this device</span>
              <span className="settings-row__note">
                No account to log out of: this erases this phone's workouts. Back up first.
              </span>
            </button>
          </div>
        </section>

        <div className="sheet-actions">
          <button className="primary" onClick={onClose}>
            <CheckIcon size={18} />
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}
