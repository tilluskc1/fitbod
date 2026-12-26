import
 { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { backupCount, backupReminder, shareBackup } from './lib/backup';
import { offerFirstBackup } from './lib/dataHome';
import { currentDevice, dismissInstallNote, installGuide, showInstallNote } from './lib/install';
import { noticeHome, screenKey } from './lib/noticeScreen';
import
 { downloadText } from './lib/download';
import
 { activeOverride, dayKey } from './lib/plan';
import
 {
  adaptWorkout,
  confirmedLoads,
  isGymKit,
  lengthOptions,
  setupOptions,
  EQUIPMENT_OPTIONS as SETUPS,
  loadOptions,
  swapCandidateFor,
  toWorkoutExercises,
  todayGlance,
} from './lib/adapt';
import
 type { Constraints, EquipmentChoice } from './lib/adapt';
import
 { createProposal, decideProposalApproval } from './lib/proposal';
import
 type { Proposal, ProposalContext } from './lib/proposal';
import
 { ownedProfile, todayConstraints, withCeiling } from './lib/constraints';
import
 type { ConstraintNotice } from './lib/constraints';
import  { FULL_BODY_A } from './data/flagship';
import { cursorFor, dayCounter, isDescribedSession, planSlots, revisePlan, skipCurrentSlot, slotAt, slotLinkFor, todayProgram, updateProfile, withSkipped } from './lib/sequence';
import { withoutCustomDay } from './lib/plan';
import { skippedToday } from './lib/planPage';
import { CHANGED_FOR_TODAY, todayDiff, todayOnly, undoToast, usualGear } from './lib/todayOnly';
import { baseTalk, customDayPreview, describedDayStatus, talkConstraints } from './lib/todayTalk';
import type { TalkState } from './lib/todayTalk';
import TodayTalk from './components/TodayTalk';
import {
  liveAdapted,
  liveExercises,
  progressionLines,
  recapHighlight,
  targetReason,
  targetPrescription,
  goHeavierFloor,
  plannedLoad,
  steppedDown,
} from './lib/liveProgression';
import { sessionRests } from './lib/sessionTime';
import { captureLogUndo, holdLive, nextHold, restoredHold, undoLog, undoShows, type DoneHold, type LogUndo } from './lib/logUndo';
import { canMoveLater, pairedPendingIndex, restAfterLog, sessionPairs, startPairs, storedPairs, type PairSource } from './lib/supersets';
import { removeTodayNotice } from './lib/exerciseActions';
import { cleanNote, noSetsNotice, setExerciseNote, swapDropsNote, swapNotice } from './lib/notes';
import { leadCompoundId, leadSlotIds, savedSetup } from './lib/progression';
import { areasOf } from './lib/areas';
import
 {
  applyCancel,
  applyCorrection,
  createSession,
  extendRest,
  updatePerformedSet,
  logSet,
  sessionProgress,
  skipExercise,
  swapPendingExercise,
  toggleRestPause,
  endRest,
  unskipExercise,
  addBackExercise,
  editSet,
  setRemaining,
  undoCarry,
  revertBurst,
  cancelEdit,
  carryWeight,
  type CarryResult,
  type Followers,
  withActivity,
  pendingResumeFor,
  resumedView,
  finishOpenWorkout,
  type PendingResume,
  idleState,
  saveOpenWorkout,
  isSameWorkout,
  unlinkedIfSameSlot,
  expireOpenWorkout,
  hasNotes,
  pendingExerciseIndex,
  type SlotLink,
} from './lib/session';
import { readHiddenResume, writeHiddenResume } from './lib/hiddenResume';
import { readReviewedWeeks, withReviewedWeek, writeReviewedWeeks } from './lib/reviewedWeeks';
import { nextWeekPreview, reviewWeeks, showsReviewCard, weekReview } from './lib/weeklyReview';
import type { ShowLoadFor } from './lib/weeklyReview';
import { ReviewWeeks, WeeklyReviewCard } from './components/WeeklyReview';
import { armRecognition, voiceSupported } from './lib/speech';
import type { SpeechRecognitionLike } from './lib/speech';
import {
  DiscardWorkoutConfirm,
  ExpiryNote,
  ResumeRow,
  StartConflictSheet,
  TypedAskSheet,
  WorkoutAskSheet,
  WorkoutMenuSheet,
  type ExpiryNoteKind,
} from './components/OpenWorkout';
import { mayExpireNow, setsLabel } from './lib/openWorkout';
import type { TalkAsk } from './components/TodayTalk';
import { bigJumpNote, burstLive, burstMark, carryMessage, heldMessage, overLastTime, setAllMessage } from './lib/carry';
import { loadModeOf, needsLoad, setUnit } from './data/flagship';
import { lastExercisePerformance } from './lib/progression';import { setWorkoutFeedback } from './lib/feedback';
import
 { EMPTY_STATE,
  startOverErase,
  STORAGE_KEY,
  exportFilename,
  loadState,
  mayReplaceOriginal,
  mergeImport,
  saveState,
  serializeExport,
  uid,
} from './lib/storage';
import { applyStoredTheme } from './lib/theme';
import type { ImportSummary, LoadedState, SaveFailureReason } from './lib/storage';
import { parseState } from './lib/validate';
import
 { unitOf } from './lib/units';
import
 { EXERCISES, exerciseById } from './data/exercises';
import
 { rankedReplacements } from './lib/replacements';
import { coachReply } from './lib/coachAnswer';
import
 type {
  AppState,
  BodyEntry,
  PerformedSet,
  WorkoutRecord,
  Profile,
  TodayOverride,
  WorkoutFeedback,
  WeekPlan,
  MuscleGroup,
} from './types';
import
 { PhoneFrame, TabBar } from './components/ui/Chrome';
import
 type { Tab } from './components/ui/Chrome';
import type { ProfileChange } from './lib/preferences';
import Sheet from './components/ui/Sheet';
import
 TodayScreen from './screens/TodayScreen';
import
 PlanScreen from './screens/PlanScreen';
import
 ProgressScreen from './screens/ProgressScreen';
import
 CoachScreen from './screens/CoachScreen';
import
 TrainScreen from './screens/TrainScreen';
import type { SetEdit } from './screens/TrainScreen';
import FeedbackSheet from './components/FeedbackSheet';
import {
  EMPTY_DRAFT,
  appVersion,
  deviceKind,
  sendFeedback,
  testerId,
  type FeedbackDraft,
  type FeedbackStatus,
} from './lib/sendFeedback';
import { finishedWorkouts } from './lib/progressTotals';
import { dayTypeOf, track } from './lib/events';
import
 RecapScreen from './screens/RecapScreen';
import
 LibraryScreen from './screens/LibraryScreen';
import ExercisesScreen from './screens/ExercisesScreen';
import SplitScreen from './screens/SplitScreen';
import { currentWeekPlan } from './lib/weekRotation';
import { disablePush, enablePush, pushAvailability, syncPushPlan, type PushAvailability } from './lib/push';
import { DEFAULT_HOUR, blockedNote, hourLabel, normalizeAskState, readAskState, recordDenied, recordNotNow, shouldAsk, writeAskState, type PushAskState } from './lib/pushAsk';
import { plannedWeekdayNames, reminderExample, reminderPlan } from './lib/reminderPlan';
import RemindersCard from './components/RemindersCard';
import RemindersSettings from './components/RemindersSettings';
import { isLibraryId, libraryExerciseById, loadLibraryIndex, prefetchLibraryAtIdle } from './data/library';
import { addLibraryExercise } from './lib/addFromLibrary';
import AddExerciseSheet from './components/AddExerciseSheet';
import
 AdaptScreen from './screens/AdaptScreen';
import DurationSheet from './components/DurationSheet';
import type { LengthScope } from './components/DurationSheet';
import GymSheet from './components/GymSheet';
import SwitchSheet from './components/SwitchSheet';
import { skipForward, switchOptions, upcomingDays } from './lib/switchDay';
import type { SwitchOption } from './lib/switchDay';
import { keepKey, todayFresher } from './lib/recovery';
import { pickConstraints, pickPreview, recoveryLabels } from './lib/switchPick';
import { bodyShade } from './lib/bodyMap';
import type { Picks } from './lib/switchPick';
import { opensOnSplash, splashAfterAdopt } from './lib/firstScreen';
import { done, headsUp, problem, toastShows, claimsSave, dropSaveClaim, TOAST_MS, type Notice } from './lib/notices';
import { DoneToast, MessageCard, NoticeCard } from './components/ui/Notices';
import BodyCheckIn from './components/BodyCheckIn';
import BodyEntrySheet from './components/BodyEntrySheet';
import BodyTrendCard, { AddBodyButton } from './components/BodyTrendCard';
import { checkInCopy, showCheckIn, upsertEntry } from './lib/bodyLog';
import NutritionCard, { NutritionOfferRow, NutritionSettings } from './components/NutritionCard';
import NutritionSheet, { type NutritionView } from './screens/NutritionSheet';
import { NUTRITION_KEY, dayTotals, entriesOn, logEntry, removeEntries, scaleMacros, showNutritionOffer, type MacroSet, type NutritionState } from './lib/nutrition';
import { parseNutritionLog, type NutritionParseResult } from './lib/nutritionParse';
import NutritionLogPill, { type NutritionLogActions } from './components/NutritionLogPill';
import { NUTRITION_SAVE_FAILED, loadNutrition, mergeNutrition, nutritionForExport, readBackupNutrition, saveNutrition } from './lib/nutritionStorage';
import { resolveTargets } from './lib/nutritionTargets';
import { weekKeyOf } from './lib/weeklyStreak';
import
 Onboarding from './components/Onboarding';
import
 SplashScreen from './screens/SplashScreen';
import
 Recovery from './components/Recovery';
import
 {
  AdjustSheet,
  ConfirmChange,
  DaySheet,
  ConfirmSheet,
  ExerciseActionsSheet,
  FinishSheet,
  SettingsSheet,
  StartOverSheet,
  BackupSheet,
  InstallSheet,
  SwapSheet,
  WhySheet,
} from './screens/Sheets';

type View = 'tabs' | 'train' | 'recap' | 'library' | 'exercises' | 'adapt' | 'split';

/**
 * (#430) A start (or a Switch) asked for while another workout is open: held until the lifter picks Save
 * and start, Back or Discard. `override` is today's override the start writes in the same update
 * (undefined leaves it); `proposalId` is the approved preview it came from.
 */
type StartIntent =
  | { kind: 'start'; next: Constraints; nextName: string; override?: TodayOverride | null; proposalId?: string }
  | { kind: 'switch'; option: SwitchOption };

/** What a start request did: began (or resumed) a workout, opened the conflict sheet, or was refused. */
type StartOutcome = 'started' | 'conflict' | 'refused';

type SheetState =
  | { kind: 'none' }
  | { kind: 'adjust' }
  | { kind: 'length' }
  | { kind: 'gym' }
  | { kind: 'switch' }
  | { kind: 'settings' }
  /** (#292) from 'today' when the name on Today opened it: closing returns to Today, not Settings. */
  | { kind: 'startOver'; from?: 'today' }
  | { kind: 'backup' }
  | { kind: 'install'; from: 'today' | 'settings' }
  | { kind: 'feedback'; from: 'settings' | 'recap' }
  | { kind: 'actions'; exerciseId: string; exerciseIndex: number; mode?: 'instructions' | 'history' }
  | { kind: 'day'; dayIndex: number }
  | { kind: 'preview' }
  | { kind: 'why'; exerciseId: string; exerciseIndex: number }
  | { kind: 'finish' }
  // (#430) The open workout's `...` sheet, its discard confirm, and the centre Ask (with or without a workout).
  | { kind: 'workoutMenu' }
  | { kind: 'discardWorkout' }
  // (Nutrition P3) `log`: a food log read from text typed in this sheet, confirmed right here.
  | { kind: 'ask'; log?: { id: number; result: NutritionParseResult } }
  | { kind: 'typedAsk' }
  | { kind: 'swap'; exerciseIndex: number }
  // (#432) Ask's Add exercise: a library row joins the open workout only.
  | { kind: 'add' }
  | { kind: 'confirm'; change: ProfileChange }
  | { kind: 'delete-workout'; workoutId: string }
  // (#520) This week's numbers: weight and optional measurements.
  | { kind: 'body' }
  // (Nutrition P1) The Nutrition sheet; `view` opens it on Quick add, Targets or Saved meals.
  // (Nutrition P3) `prefill`: Ask's Edit opens Custom entry with what was read.
  | { kind: 'nutrition'; view?: NutritionView; prefill?: { name: string; macros: MacroSet } };

interface SaveUi {
  kind: 'idle' | 'saved' | 'error';
  reason?: SaveFailureReason;
  message?: string;
}

// (#360) Read on the first render, not at import: main.tsx applies the cached catalog additions first, so a
// saved gym item or preference for an addition is known when the profile is validated.
let INITIAL: LoadedState | undefined;
const initialState = () => (INITIAL ??= loadState());

/** An event's timestamp; only ever called from handlers. */
function stampNow(): string {
  return new Date().toISOString();
}

function initialSaveUi(load: LoadedState): SaveUi {
  if (load.status === 'unavailable') {
    return { kind: 'error', reason: 'unavailable', message: load.error ?? 'Storage is unavailable.' };
  }
  if (load.status === 'migrated' && load.error) {
    return { kind: 'error', reason: 'unavailable', message: load.error };
  }
  return load.status === 'empty' ? { kind: 'idle' } : { kind: 'saved' };
}

const NO_EXCLUSIONS: string[] = [];
/** (#333) Finish's partial-save Heads-up, which a failed save makes untrue. */
const PARTIAL_SAVE = /^Saved the completed sets\./;

/**
 * (#263) Starting over remounts the app from storage, exactly as a first
 * launch reads it, so no in-memory screen, sheet or session survives an erase.
 */
export default function App() {
  const [boot, setBoot] = useState(() => ({ run: 0, initial: initialState() }));
  return (
    <AppRun
      key={boot.run}
      initial={boot.initial}
      onStartOver={() => setBoot((current) => ({ run: current.run + 1, initial: loadState() }))}
    />
  );
}

function AppRun({ initial, onStartOver }: { initial: LoadedState; onStartOver: () => void }) {
  const [state, setState] = useState<AppState>(initial.state);
  const [view, setView] = useState<View>('tabs');
  const [tab, setTab] = useState<Tab>('today');
  const [sheet, setSheet] = useState<SheetState>({ kind: 'none' });
  // (#255) The feedback note being written, for this visit only: never stored.
  const [feedbackDraft, setFeedbackDraft] = useState<FeedbackDraft>(EMPTY_DRAFT);
  // The send lives here with the draft, so closing the sheet mid-send never loses or repeats a note.
  const [feedbackStatus, setFeedbackStatus] = useState<FeedbackStatus>('idle');
  const feedbackSending = useRef(false);
  const [pending, setPending] = useState<Proposal | null>(null);
  const [pendingNotices, setPendingNotices] = useState<ConstraintNotice[]>([]);
  const [recapId, setRecapId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  /** (#297) Plan's "why days differ" line, tapped away: this app session only, never stored. */
  const [planTipShown, setPlanTipShown] = useState(true);
  // #306: the carry the toast's Undo would reverse; one burst per edited set while its toast is up.
  const [carryUndo, setCarryUndo] = useState<{
    key: string;
    message: string;
    sessionId: string;
    exerciseIndex: number;
    exerciseId: string;
    previous: CarryResult['previous'];
    followers: Followers;
    /** The exercise's sets as this burst left them; see `burstLive`. */
    mark: string;
    /** A logged set this burst edited (#309), as it was before the burst: Undo puts it back. */
    edited?: CarryResult['previous'][number];
    /** The edited set as it was when the burst began: a refused keystroke puts it back (#309 review 2). */
    origin?: CarryResult['previous'][number];
    /** The "Big jump" heads-up this toast carries; it outlives the Undo when a set is logged (#309 review 2). */
    note?: string;
    /** (#371) A − or + tap is in this burst: Undo puts the edited set back to `origin` too. */
    stepped?: boolean;
  } | null>(null);
  // (#557) The last Log's Undo and the "Exercise done" hold: in memory only, never stored.
  const [logUndo, setLogUndo] = useState<LogUndo | null>(null);
  const [doneHold, setDoneHold] = useState<DoneHold | null>(null);
  // (#557) Next was tapped for the rest that started at this stamp: a reload must not bring the hold back. Tab-only, not stored data.
  const [nextTapped, setNextTapped] = useState<string>(() => { try { return sessionStorage.getItem('fitbod.holdNext') ?? ''; } catch { return ''; } });
  /** (#557) Today-only rest change per exercise, in seconds (-30, 0, +30): the Change rest sheet. In memory only. */
  const [restShift, setRestShift] = useState<{ sessionId: string; byId: Record<string, number> }>({ sessionId: '', byId: {} });
  // (#369) The exercise a Later toast's Undo brings back; offered only while that very toast shows.
  const [laterUndo, setLaterUndo] = useState<{ message: string; sessionId: string; exerciseIndex: number } | null>(null);
  // A burst whose exercise changed by any other path is over: no Undo, no fixed followers.
  const liveCarry = carryUndo !== null && burstLive(state.current, carryUndo.exerciseIndex, carryUndo.mark) ? carryUndo : null;
  /**
   * (#327) A typed weight more than 10% over last time, held on its own set. Its Heads-up offers
   * "Apply to all" until then, the next edit in any cell, leaving the exercise, or Finish. In memory only.
   */
  const [held, setHeld] = useState<{
    text: string;
    sessionId: string;
    exerciseIndex: number;
    exerciseId: string;
    setIndex: number;
    kg: number;
    /** The sets that followed the typed one when its burst began. */
    followers: number[];
    edited?: CarryResult['previous'][number];
    origin?: CarryResult['previous'][number];
    /** (#371 review 1) The held burst came from − or + taps: Apply to all's Undo puts the tapped set back too. */
    stepped?: boolean;
  } | null>(null);
  const jumpWarned = useRef(new Map<string, string>());
  const jumpBase = useRef(new Map<string, number>());
  const [saveUi, setSaveUi] = useState<SaveUi>(() => initialSaveUi(initial));
  // The one feedback write the screens can speak about. It only becomes "saved"
  // when saveState verified the write that carried this answer.
  const [feedbackWrite, setFeedbackWrite] = useState<
    { key: string; kind: 'saving' | 'saved' | 'error' } | null
  >(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // A stored profile means onboarding already happened: a reload must never
  // drop a resumed or just-finished session behind the splash again.
  const [showSplash, setShowSplash] = useState(() => opensOnSplash(initial.state));
  // (#477) A restore file that parsed cleanly, held here until the lifter confirms; cancel discards it
  // untouched. `fromSplash` tells confirmRestore whether to drop the splash once a profile lands.
  const [pendingRestore, setPendingRestore] = useState<{ filename: string; state: AppState; fromSplash: boolean } | null>(null);
  // (Nutrition P1) The staged file's optional nutrition sibling; null when absent or malformed.
  const [pendingNutrition, setPendingNutrition] = useState<NutritionState | null>(null);
  // (Nutrition P1) Its own key, read once here and re-read before every write and on another tab's change.
  const [nutrition, setNutrition] = useState<NutritionState>(() => loadNutrition().state);
  const nutritionRef = useRef(nutrition);
  const [nutritionError, setNutritionError] = useState<string | null>(null);
  /** (Nutrition P1) Apply a change to the freshest stored copy, then save; a failed save keeps it in this tab. */
  const nutritionUnsaved = useRef(false);
  const changeNutrition = (change: (state: NutritionState) => NutritionState): boolean => {
    const stored = loadNutrition();
    // After a failed save the newest copy is this tab's, not the stored one.
    const base = stored.status === 'ok' && !nutritionUnsaved.current ? stored.state : nutritionRef.current;
    const next = change(base);
    const saved = saveNutrition(next, base.revision, dayKey(new Date()));
    nutritionRef.current = saved.ok ? saved.state : next;
    setNutrition(nutritionRef.current);
    setNutritionError(saved.ok ? null : saved.error);
    nutritionUnsaved.current = !saved.ok;
    return saved.ok;
  };
  /** (Nutrition P3) A typed or spoken message read as food; null with Nutrition off, so the coach is unchanged. */
  const readFoodLog = (text: string): NutritionParseResult | null =>
    nutritionRef.current.enabled ? parseNutritionLog(text, nutritionRef.current.favorites) : null;
  /** (Nutrition P3) Ask's pill: logs on the local day of the tap itself, so a log after midnight lands on the new day. */
  const nutritionLog: NutritionLogActions = {
    log: (proposal) => {
      let id: string | null = null;
      let refused = "Couldn't log that.";
      const saved = changeNutrition((prev) => {
        const now = new Date();
        const logged = logEntry(prev, {
          ...proposal.macros,
          name: proposal.name,
          servings: proposal.servings,
          source: 'voice',
          ...(proposal.favoriteId ? { favoriteId: proposal.favoriteId } : {}),
          ...(proposal.servingLabel ? { servingLabel: proposal.servingLabel } : {}),
          ...(proposal.kcalFromMacros ? { kcalFromMacros: true } : {}),
        }, now, dayKey(now));
        if (!logged.ok || !logged.entry) {
          if (!logged.ok) refused = logged.error;
          return prev;
        }
        id = logged.entry.id;
        return logged.state;
      });
      // Kept in this tab even when the phone refuses the save; say so on the pill too.
      return id ? { id, ...(saved ? {} : { note: NUTRITION_SAVE_FAILED }) } : { error: refused };
    },
    undo: (id) => { changeNutrition((prev) => removeEntries(prev, [id])); },
    edit: (proposal) => {
      const { kcal, ...rest } = scaleMacros(proposal.macros, proposal.servings);
      // Worked-out calories stay blank, so the form works them out again from what is saved.
      setSheet({ kind: 'nutrition', prefill: { name: proposal.name, macros: proposal.kcalFromMacros ? rest : { ...rest, ...(kcal !== undefined ? { kcal } : {}) } } });
    },
  };

  // (Nutrition P1) Another tab logged, edited or erased nutrition: show its copy.
  useEffect(() => {
    const onNutritionStorage = (event: StorageEvent) => {
      if (event.key !== NUTRITION_KEY && event.key !== null) return;
      const loaded = loadNutrition();
      if (loaded.status !== 'ok' && loaded.status !== 'empty') return;
      nutritionRef.current = loaded.state;
      setNutrition(loaded.state);
    };
    window.addEventListener('storage', onNutritionStorage);
    return () => window.removeEventListener('storage', onNutritionStorage);
  }, []);
  const [recovery, setRecovery] = useState<{ message: string; raw: string } | null>(
    initial.status === 'corrupt'
      ? { message: initial.error ?? 'Saved data could not be read.', raw: initial.raw ?? '' }
      : null,
  );
  // (#430) A start or Switch waiting on the conflict sheet (replaces #19's discard-only prompt).
  const [startIntent, setStartIntent] = useState<StartIntent | null>(null);
  /** (#430) The workout id whose resume row is hidden on this device (`hiddenResume.ts`). */
  const [hiddenResume, setHiddenResume] = useState<string | null>(() => readHiddenResume());
  /** (#519) The weeks whose Sunday review was dismissed on this device (`reviewedWeeks.ts`). */
  const [reviewedWeeks, setReviewedWeeks] = useState<string[]>(() => readReviewedWeeks());
  /** (#519) The review a "Saved to Progress › Weeks" toast's Undo brings back; offered only while that toast shows. */
  const [reviewUndo, setReviewUndo] = useState<{ message: string; week: string } | null>(null);
  /** (#430) The one-time note after an expiry; in memory only, so it shows once. */
  const [expiryNote, setExpiryNote] = useState<{ kind: ExpiryNoteKind; sets: number } | null>(null);
  /** (#430) A centre Ask handed to Today's planner: voice opens the mic, text builds the day. */
  const [talkAsk, setTalkAsk] = useState<TalkAsk | null>(null);
  const askSeqRef = useRef(0);
  /** (#430) Voice was refused in this tab: the centre Ask shows its question mark and opens the typed sheet. */
  const [voiceBlocked, setVoiceBlocked] = useState(false);
  /** First-weight steps skipped in this tab; in memory only, never stored. */
  /** (#134) Keep tapped on the fresher-day offer: this slot, today. In memory only, never stored. */
  const [keptFresher, setKeptFresher] = useState<string | null>(null);
  /** (#193) The Today composer is open or previewing; it clears this when it closes or unmounts. */
  const [composing, setComposing] = useState(false);

  const appliedProposalRef = useRef<string | null>(null);
  const proposalRevisionRef = useRef(0);
  const revisionRef = useRef(initial.revision);
  const pendingWriteRef = useRef<string | undefined>(undefined);
  const adoptingRef = useRef(false);
  const forceSaveRef = useRef(initial.status === 'corrupt');
  // (#430) A Resume tap not yet acted on: held here, never stored (see `pendingResumeFor`).
  const [pendingResume, setPendingResume] = useState<PendingResume | null>(null);
  /** The open workout as the logger shows it: a waiting Resume's time away left out (display only). */
  const openNow = state.current;
  const shownCurrent = useMemo(() => openNow && resumedView(openNow, pendingResume), [openNow, pendingResume]);
  /** (#430) What listeners registered once (storage, visibility) need to read: the latest render's values. */
  const liveRef = useRef({ view, current: state.current, sheetOpen: false });
  useLayoutEffect(() => {
    liveRef.current = { view, current: shownCurrent, sheetOpen: sheet.kind !== 'none' || startIntent !== null };
  });

  /* ---------- persistence ---------- */

  /**
   * One write attempt. The failed-save banner's Retry runs the same path, so a
   * retry after freeing space or unblocking storage persists exactly once.
   */
  const attemptSave = useCallback(() => {
    const result = saveState(state, revisionRef.current, {
      force: forceSaveRef.current,
      pendingWrite: pendingWriteRef.current,
    });
    if (result.ok) {
      pendingWriteRef.current = undefined;
      forceSaveRef.current = false;
      revisionRef.current = result.revision;
      setSaveUi({ kind: 'saved' });
      setConflict(null);
      // The write that covered this answer succeeded, so it is genuinely saved.
      setFeedbackWrite((current) => (current ? { ...current, kind: 'saved' } : current));
    } else {
      if (result.pendingWrite) pendingWriteRef.current = result.pendingWrite;
      setSaveUi({ kind: 'error', reason: result.reason, message: result.error });
      // (#351) The save a "Workout saved." toast claimed did not happen; a later Retry raises nothing.
      setNotice(dropSaveClaim);
      if (result.reason === 'stale') setConflict(result.error);
      setFeedbackWrite((current) => (current ? { ...current, kind: 'error' } : current));
    }
  }, [state]);

  // (#431) Saved data naming a library exercise loads the library's index at idle, after the first
  // render, so the Exercises screen opens warm. History never waits on it: records keep their own names.
  // (#432) Loaded, an added row logs as its family (seconds held, no weight): render again.
  const [, setLibraryTick] = useState(0);
  const libraryLoadedTick = () => setLibraryTick((n) => n + 1);
  useEffect(() => prefetchLibraryAtIdle(initial.state, libraryLoadedTick), [initial.state]);

  useEffect(() => {
    // Never write back what was just loaded. An identity check, not a one-shot flag: StrictMode
    // re-runs this on mount, and a spent flag wrote an empty record over a start over (#263).
    if (recovery || state === initial.state) return;
    if (adoptingRef.current) {
      adoptingRef.current = false;
      return;
    }
    attemptSave();
  }, [state, initial.state, recovery, attemptSave]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || recovery) return;
      const loaded = loadState();
      if (loaded.status === 'corrupt') return;
      if (loaded.revision <= revisionRef.current) return;
      if (saveUi.kind === 'error') {
        setConflict('Another tab saved newer data. This tab still has unsaved changes.');
        return;
      }
      proposalRevisionRef.current += 1;
      adoptingRef.current = true;
      revisionRef.current = loaded.revision;
      // A newer snapshot can merge/reorder even same-ID exercise segments.
      setSheet((open) =>
        open.kind === 'actions' ||
        open.kind === 'why' ||
        open.kind === 'day' ||
        open.kind === 'swap'
          ? { kind: 'none' }
          : open,
      );
      setState(loaded.state);
      // (#430) A tab logging a workout another tab saved, discarded or expired goes back to Today and says so.
      const live = liveRef.current;
      if (live.view === 'train' && live.current && loaded.state.current?.id !== live.current.id) {
        const savedThere = loaded.state.history.some((workout) => workout.id === live.current?.id);
        setView('tabs');
        setTab('today');
        setNotice(headsUp(savedThere
          ? 'This workout was saved in another tab. Find it in Progress.'
          : 'This workout was closed in another tab.'));
      }
      // A tab left on the splash follows another tab's onboarding to Today (#288).
      setShowSplash((shown) => splashAfterAdopt(shown, loaded.state));
      setSaveUi({ kind: 'saved' });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [recovery, saveUi.kind]);

  const sessionRunning = Boolean(state.current);

  useEffect(() => {
    if (!sessionRunning) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [sessionRunning]);

  // (#134) Outside a session `now` does not tick: coming back to the app refreshes it.
  // (#430) Coming back (`visibilitychange` or a `pageshow` from the back-forward cache) to a workout that
  // went idle meanwhile lands on Today with the row, or the expiry note. A sheet or a field being edited
  // keeps the workout screen; so does a workout still active. Locking the phone is not activity.
  useEffect(() => {
    const onReturn = (event: Event) => {
      if (event.type === 'visibilitychange' && document.visibilityState !== 'visible') return;
      const at = Date.now();
      setNow(at);
      const live = liveRef.current;
      if (live.view !== 'train' || !live.current || live.sheetOpen) return;
      if (idleState(live.current, at) === 'active') return;
      const focused = document.activeElement;
      if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement || focused instanceof HTMLSelectElement) return;
      setView('tabs');
      setTab('today');
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('pageshow', onReturn);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('pageshow', onReturn);
    };
  }, []);

  // (#295) Only a Done toast passes on its own, 4 s from when it shows; one fired during a sheet
  // waits for the sheet to close. Heads-up and Problem cards wait for the user.
  const saveFailed = saveUi.kind === 'error';
  const problemUp = saveFailed || conflict !== null;
  // (#332) A Problem appearing clears the Done showing at that moment: the toast goes, the Problem
  // stays (#295). A Done raised while a Problem is already up (an export, an Undo-able carry) shows
  // as usual, below the card. "Appears" is per source: a failed save, then a tab conflict. Adjusted
  // while rendering, so a cleared toast never paints beside the card.
  const [problemWas, setProblemWas] = useState({ saveFailed, conflict });
  if (problemWas.saveFailed !== saveFailed || problemWas.conflict !== conflict) {
    setProblemWas({ saveFailed, conflict });
    const appeared = (saveFailed && !problemWas.saveFailed) || (conflict !== null && problemWas.conflict === null);
    if (appeared && notice?.kind === 'done') setNotice(null);
  }
  // (#351) A Done claiming a save never paints under a standing save error. Hidden here, because the
  // save that may clear the error runs after this render; cleared in attemptSave once it fails.
  const toastUp = !(saveFailed && claimsSave(notice)) && toastShows(notice, sheet.kind !== 'none');
  // Finish's partial-save Heads-up (#333) says the sets were saved, which a failed save makes untrue,
  // so it goes whenever a Problem is up.
  useEffect(() => {
    if (problemUp && notice && PARTIAL_SAVE.test(notice.text)) setNotice(null);
  }, [problemUp, notice]);
  useEffect(() => {
    if (!toastUp) return;
    const timer = window.setTimeout(() => setNotice(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [notice, toastUp]);

  /**
   * (#430, D1) Expiry: an open workout idle 6 h, or idle past local midnight, goes to history with its sets
   * byte-identical (or closes when it has none), and never moves the plan. Only from a visible tab, never in
   * Recovery, never under a failed save and never on the workout screen. Storage is read first: a newer
   * write from another tab is adopted instead, so two tabs make one record (`expireOpenWorkout` is
   * idempotent by id).
   */
  useEffect(() => {
    const open = state.current;
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    if (!open || !mayExpireNow({ open: true, visible, onWorkoutScreen: view === 'train', recovery: Boolean(recovery), saveFailed })) return;
    const result = expireOpenWorkout(state, now);
    if (!result) return;
    const loaded = loadState();
    if (loaded.status !== 'corrupt' && loaded.status !== 'unavailable' && loaded.revision > revisionRef.current) {
      proposalRevisionRef.current += 1;
      adoptingRef.current = true;
      revisionRef.current = loaded.revision;
      setState(loaded.state);
      return;
    }
    setState((currentState) =>
      currentState.current?.id === open.id ? expireOpenWorkout(currentState, now)?.state ?? currentState : currentState,
    );
    if (result.outcome === 'saved' || result.outcome === 'closed') {
      // Intentional: expiry is driven by the clock and storage (external), not by a user event, so its note
      // is raised here, once; the next pass finds no open workout and returns before this line.
      // eslint-disable-next-line react/set-state-in-effect
      setExpiryNote({ kind: result.outcome, sets: result.sets });
    }
  }, [now, state, recovery, saveFailed, view]);

  // (#259) A message stays on the screen it was raised on. A new message is stamped with the screen
  // it first shows on, so a handler that sets a message and moves screen in one update stamps the new
  // screen; a later move clears it (or carries it, recap to Today). A layout effect, so a message
  // leaving with the screen is gone before the next screen paints.
  const screen = screenKey(view, tab);
  const onToday = view === 'tabs' && tab === 'today';
  const noticeScreenRef = useRef<string | null>(null);
  const stampedNoticeRef = useRef<Notice | null>(null);
  useLayoutEffect(() => {
    if (notice !== stampedNoticeRef.current) {
      stampedNoticeRef.current = notice;
      noticeScreenRef.current = notice ? screen : null;
      return;
    }
    if (noticeScreenRef.current === null) return;
    const home = noticeHome(noticeScreenRef.current, screen);
    noticeScreenRef.current = home;
    if (home === null) setNotice(null);
  }, [notice, screen]);

  /* ---------- derived ---------- */

  /** Every screen reads the owned loads (#194); Settings edits the stored profile itself. */
  const profile = useMemo(() => ownedProfile(state.profile), [state.profile]);
  const unit = unitOf(profile);
  const today = useMemo(() => new Date(now), [now]);
  const todayKey = dayKey(today);
  // (Nutrition P1) Outside a workout `now` only moves on return to the app; an app left open overnight
  // rolls over to the new local day just after midnight.
  useEffect(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    const next = new Date(y, m - 1, d + 1, 0, 0, 5).getTime();
    let timer = 0;
    // A clock or time-zone change can fire it while it is still the same day: wait again instead of stopping.
    const arm = () => {
      timer = window.setTimeout(() => (dayKey(new Date()) === todayKey ? arm() : setNow(Date.now())), Math.max(1000, next - Date.now()));
    };
    arm();
    return () => window.clearTimeout(timer);
  }, [todayKey]);
  const override = useMemo(() => activeOverride(state, today), [state, today]);

  /**
   * (#476) The week rotation Plan's week strip and the split screen both read: the stored week when
   * it is still this week's, else a fresh compose (read-only; never persisted just by rendering it,
   * lesson 33). The split screen is the only place that writes `state.weekPlan`.
   */
  const weekPlan = useMemo(() => currentWeekPlan(state.weekPlan, state.history, today), [state.weekPlan, state.history, today]);

  /**
   * (S10, #517) Push reminders. `pushState` is what this browser can do now (null until read, after the
   * first render: browser APIs never run at render, lesson 45). The ask record and the reminder hour and
   * nudge choices live in one small device-local key (lib/pushAsk).
   */
  const [pushState, setPushState] = useState<PushAvailability | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const [askState, setAskState] = useState<PushAskState>(() => readAskState());
  // Every change is stored from here, so updates can be functional (a prompt's late answer must not
  // undo an hour or nudge picked while it was open).
  // Only a real change is written: Start over erases every app key and remounts, and an untouched
  // record must not come back (name-start-over e2e).
  const askStored = useRef(JSON.stringify(askState));
  useEffect(() => {
    const json = JSON.stringify(askState);
    if (json === askStored.current) return;
    askStored.current = json;
    writeAskState(askState);
  }, [askState]);
  const completedWorkouts = backupCount(state.history);
  // (review) A future ask date or a baseline above the history (Start over, restore) is fixed against
  // today, so the snooze can run out. Same object when sound, so this settles in one pass.
  const soundAsk = normalizeAskState(askState, today, completedWorkouts);
  if (soundAsk !== askState) setAskState(soundAsk);
  useEffect(() => {
    let live = true;
    const read = () => void pushAvailability().then((value) => live && setPushState(value), () => live && setPushState('unsupported'));
    read();
    // Back from the phone's Settings (a block lifted, or set): read it again.
    const onVisible = () => document.visibilityState === 'visible' && read();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  const reminderMinutes = profile?.sessionMinutes ?? 35;
  const reminderDays = profile?.daysPerWeek ?? 3;
  const pushHour = askState.hour ?? DEFAULT_HOUR;
  // Keyed by the day, not `now`: mid-session `now` ticks every second, and the plan only changes daily.
  // Names come from the slot Today's header shows (`slotAt`), so the plan follows the cursor too.
  const pushPlan = useMemo(() => {
    const noon = new Date(`${todayKey}T12:00:00`);
    const source = { plan: state.plan, planRevision: state.planRevision, programCursor: state.programCursor, history: state.history, weekPlan: state.weekPlan };
    return reminderPlan({ state: source, now: noon, minutes: reminderMinutes, daysPerWeek: reminderDays, nudge: askState.nudge !== false });
  }, [state.plan, state.planRevision, state.programCursor, state.weekPlan, state.history, todayKey, reminderMinutes, reminderDays, askState.nudge]);
  const pushPlanKey = JSON.stringify(pushPlan);
  // On app open (once reminders read as on), when the plan changes and when a workout finishes.
  useEffect(() => {
    if (pushState !== 'on') return;
    void syncPushPlan({ plan: JSON.parse(pushPlanKey), ...(askState.hour === undefined ? {} : { hour: askState.hour }) });
  }, [pushState, pushPlanKey, askState.hour]);
  const pushSettings = () => ({ plan: pushPlan, ...(askState.hour === undefined ? {} : { hour: askState.hour }) });
  /** Straight from the tap: iOS shows the permission prompt only for a user gesture. */
  const turnOnReminders = (from: 'card' | 'settings') => {
    if (pushBusy) return;
    setPushBusy(true);
    const asking = enablePush(pushSettings());
    void asking.then(async (result) => {
      setPushBusy(false);
      if (result === 'on') {
        setPushState('on');
        setNotice(done('Reminders on.'));
        return;
      }
      if (result === 'denied') setAskState((prev) => recordDenied(prev));
      // A prompt closed without an answer is a Not now from the card (one ask, snoozed), never a refusal.
      else if (result === 'dismissed') {
        if (from === 'card') setAskState((prev) => recordNotNow(prev, new Date(), completedWorkouts));
      } else if (result === 'error') {
        if (from === 'card') setAskState((prev) => recordNotNow(prev, new Date(), completedWorkouts));
        setNotice(headsUp('Reminders did not turn on. Try again in Settings.'));
      }
      setPushState(await pushAvailability().catch(() => 'unsupported' as const));
    });
  };
  const turnOffReminders = () => {
    if (pushBusy) return;
    setPushBusy(true);
    void disablePush().then(async () => {
      setPushBusy(false);
      setPushState(await pushAvailability().catch(() => 'unsupported' as const));
    });
  };
  const notNowReminders = (toast: boolean) => {
    setAskState((prev) => recordNotNow(prev, new Date(), completedWorkouts));
    if (toast) setNotice(done('No problem. Turn reminders on in Settings.'));
  };
  const askReminders = shouldAsk({ availability: pushState, completedWorkouts, state: soundAsk, now: today });
  // Nudge off drops only past days, so the example (today on) reads the same plan.
  const reminderCardExample = reminderExample(pushPlan, todayKey);

  /** Today's constraints, a described day's focus and skip included (#193); see `todayConstraints`. */
  const constraints: Constraints = useMemo(() => todayConstraints(profile, override), [override, profile]);
  /** Today's gear and time without a described day: what the planned days are rated with. */
  const plainConstraints = useMemo(() => {
    const { focus: _focus, skip: _skip, ...plain } = constraints;
    return plain;
  }, [constraints]);

  const exclusions = profile?.exclusions ?? NO_EXCLUSIONS;
  /** The slot the sequence is up to: the real A/B/C day, not a repeated fixture. */
  const slot = useMemo(
    () => slotAt(state.plan, state.planRevision, state.programCursor),
    [state.plan, state.planRevision, state.programCursor],
  );
  /** The plan's day after the one on offer, for "Skip to …" (#184). */
  const nextSlotName = useMemo(() => {
    const slots = planSlots(state.plan);
    return slot && slots.length > 1 ? slots[(slot.index + 1) % slots.length]?.name : undefined;
  }, [slot, state.plan]);
  /** Plan: the rest of the week after the day up next, each priced as Today will price it (#186, #203). */
  const upcoming = useMemo(
    () => (profile && slot ? upcomingDays(profile, state.plan, slot, state.history) : []),
    [profile, slot, state.plan, state.history],
  );
  /**
   * (#134) A fresher day than the one up next. `now` only ticks while a session is open, and then
   * the gate returns before pricing any day, so following `today` stays cheap.
   */
  const fresher = useMemo(
    () => todayFresher(profile, state, plainConstraints, keptFresher, today),
    [profile, state, plainConstraints, keptFresher, today],
  );
  /** (#518) The plan's day names from the day up next, in order: the This week card names its upcoming days with them. */
  const nextNames = useMemo(() => {
    const slots = planSlots(state.plan);
    return slot ? slots.map((_, offset) => slots[(slot.index + offset) % slots.length].name) : [];
  }, [slot, state.plan]);
  const slotLabel = useMemo(() => {
    const slots = planSlots(state.plan);
    return slot ? dayCounter(slot.index, slots.length) : undefined;
  }, [slot, state.plan]);
  /**
   * The slot's own program, prescribed from this user's plan and history. One
   * value feeds Today, the review, the logger and the sheets, so no screen can
   * describe work the next one will not ask for.
   */
  /**
   * The slot's day for a length and setup: longer than the saved length adds work (#17), a
   * shorter one is trimmed by adaptWorkout on the timer's model (#203), and a setup other than
   * the saved one is rebuilt from that setup's kit (#188).
   */
  const programFor = useCallback(
    (today: Partial<Constraints> = {}) => (profile && slot ? todayProgram(profile, slot, state.history, today) : FULL_BODY_A),
    [profile, slot, state.history],
  );
  const program = useMemo(() => programFor(constraints), [programFor, constraints]);
  /** The saved setup's day at today's length: what the saved gear runs and restores to. */
  const homeProgram = useMemo(() => programFor({ minutes: constraints.minutes }), [programFor, constraints.minutes]);
  /** Today's setup (and described day) at the saved length: the base the duration sheet compares against. */
  const defaultProgram = useMemo(
    () => programFor({ equipment: constraints.equipment, focus: constraints.focus, skip: constraints.skip }),
    [programFor, constraints.equipment, constraints.focus, constraints.skip],
  );
  /**
   * (#88) The pairs a change is fitted and priced with: the profile's. (#430, ruling 4a) An open workout
   * no longer changes what Today plans, so a change is always fitted as the day it would start.
   */
  const fitPairing: PairSource | null = profile;
  /** A proposed adaptation: another setup or a described day is rebuilt, the saved one adapts the saved day. */
  const adaptFor = useCallback(
    // The saved day at another length is the length sheet's rebuild (#193: the composer's time chip).
    (next: Constraints, pairing: PairSource | null = fitPairing) => adaptWorkout(next.equipment === 'home' && !next.focus && next.minutes === constraints.minutes ? homeProgram : programFor(next), next, exclusions, profile?.goal, pairing),
    [homeProgram, programFor, exclusions, constraints.minutes, profile?.goal, fitPairing],
  );
  const adapted = useMemo(
    () => adaptWorkout(program, constraints, exclusions, profile?.goal, profile),
    [program, constraints, exclusions, profile],
  );

  /**
   * Today's numbers come from the recorded history, not the program fixture.
   * The shape of the session still comes from the adaptation.
   */
  const liveProgram = useMemo(
    () => (profile ? liveAdapted(adapted, profile, state.history) : adapted),
    [adapted, profile, state.history],
  );

  const current = state.current;
  // (#520) Today's Weekly check-in: no weigh-in this Monday–Sunday week, not skipped, no workout open.
  const checkInShown = showCheckIn({
    log: state.bodyLog,
    skippedWeek: state.bodyPromptSkippedWeek,
    now: today,
    workoutOpen: Boolean(current),
  });
  /** (#519) Loads compare as the lifter reads them, the same reading S9's New best uses. */
  const showLoadFor: ShowLoadFor = useCallback(
    (exerciseId: string) => plannedLoad(profile?.loads ?? {}, state.history, exerciseId, unit),
    [profile?.loads, state.history, unit],
  );
  const daysPerWeek = profile?.daysPerWeek ?? 3;
  // (#519) Keyed on the calendar day, not the clock: `now` ticks every second during a workout, and the
  // review only changes with the day, the history or the plan.
  const reviewDay = dayKey(today);
  const workoutOpen = Boolean(current);
  // (#519) The Sunday review on Today: derived from history, hidden while a workout is open or once dismissed.
  const todayReview = useMemo(() => {
    const day = new Date(`${reviewDay}T12:00:00`);
    return showsReviewCard(state.history, day, { workoutOpen, dismissed: reviewedWeeks })
      ? weekReview(state.history, day, daysPerWeek, showLoadFor)
      : null;
  }, [state.history, reviewDay, workoutOpen, reviewedWeeks, daysPerWeek, showLoadFor]);
  // (#519) Progress › Weeks, derived only while Progress shows.
  const progressWeeks = useMemo(
    () => (tab === 'progress' ? reviewWeeks(state.history, new Date(`${reviewDay}T12:00:00`), daysPerWeek, showLoadFor) : []),
    [tab, state.history, reviewDay, daysPerWeek, showLoadFor],
  );
  /** (#88) The running session's supersets: the pairs stored when it started, never re-derived. */
  const currentPairs = useMemo(() => (current ? storedPairs(current.exercises) : []), [current]);
  // (#432) The logger with an added library row needs the index now, not at idle, to log it as its family.
  const loggingLibrary = view === 'train' && Boolean(current?.exercises.some((item) => isLibraryId(item.exerciseId)));
  useEffect(() => {
    if (!loggingLibrary) return;
    let live = true;
    void loadLibraryIndex().then((ok) => ok && live && libraryLoadedTick());
    return () => {
      live = false;
    };
  }, [loggingLibrary]);
  // (#327) A held jump's Heads-up lasts while its exercise is the one being logged and its card is up.
  const heldLive = held !== null && view === 'train' && current?.id === held.sessionId && notice?.text === held.text
    && pairedPendingIndex(current, currentPairs) === held.exerciseIndex && current.exercises[held.exerciseIndex]?.exerciseId === held.exerciseId;
  if (held !== null && !heldLive) {
    setHeld(null);
    if (notice?.text === held.text) setNotice(null);
  }
  // (#557) "Exercise done" holds until Next, also after a reload: read from the stored session when nothing is held in memory.
  const shownHold = holdLive(doneHold, current) ? doneHold
    : doneHold === null && current && nextTapped !== `${current.id}|${current.restStartedAt}` ? restoredHold(current, currentPairs) : null;
  /**
   * (#219) A described day's status and reasons, read as its preview did; null on a planned day.
   * (#430, ruling 4a) Today shows the plan while a workout is open, so this always reads the plan's day.
   */
  const described = useMemo(
    () => (!profile ? null : describedDayStatus(constraints, program, liveProgram, profile)),
    [constraints, program, liveProgram, profile],
  );

  const pendingAdapted = useMemo(
    () => (pending ? adaptFor(pending.constraints) : null),
    [pending, adaptFor],
  );
  /** (#219) The review of a described day reads as Today will: its own status, never the generator's requirements. */
  const pendingDescribed = useMemo(
    () => (pending && pendingAdapted && profile ? describedDayStatus(pending.constraints, programFor(pending.constraints), pendingAdapted, profile) : null),
    [pending, pendingAdapted, profile, programFor],
  );

  /**
   * The workout Today is showing, expressed as the logger's model: today's adapted program. Sheets read
   * this instead of the generated plan, so they can never describe a movement that is not on screen.
   * (#430, ruling 4a) An open workout never takes Today over: Today, Plan and their sheets show the plan.
   */
  const todayExercises = useMemo(
    () => (profile ? liveExercises(liveProgram, profile, state.history) : toWorkoutExercises(adapted)),
    [adapted, liveProgram, profile, state.history],
  );
  /** The name, counts and minutes of that same day, for Plan, View session and Coach alike (#189, #200). */
  const todayDay = useMemo(() => todayGlance(adapted, null, Boolean(override), profile?.goal, profile), [adapted, override, profile]);

  /** The one-line reason behind each computed target, keyed by exercise. */
  const targetNotes = useMemo(() => {
    const notes: Record<string, string> = {};
    if (!profile) return notes;
    const lead = leadCompoundId(liveProgram.exercises.map((exercise) => exercise.exerciseId));
    for (const exercise of liveProgram.exercises) {
      const reason = targetReason(exercise.exerciseId, profile, state.history, unit, exercise.exerciseId === lead, liveProgram.setup);
      if (reason) notes[exercise.exerciseId] = reason;
    }
    return notes;
  }, [liveProgram, profile, state.history, unit]);
  // #165: exercises whose next target is "your next one up", keyed to the load it starts above.
  const goHeavier = useMemo(() => {
    const floors: Record<string, number> = {};
    if (!profile || !current) return floors;
    const lead = leadCompoundId(current.exercises.map((exercise) => exercise.exerciseId));
    for (const exercise of current.exercises) {
      const floor = goHeavierFloor(exercise.exerciseId, profile, state.history, exercise.exerciseId === lead, exercise.setup);
      if (floor !== null) floors[exercise.exerciseId] = floor;
    }
    return floors;
  }, [profile, current, state.history]);
  // S15 (#522): exercises the planner stepped down today (deload, stall, comeback): no PR target on them.
  const stepDowns = useMemo(() => {
    const down: Record<string, boolean> = {};
    if (!profile || !current) return down;
    const lead = leadCompoundId(current.exercises.map((exercise) => exercise.exerciseId));
    for (const exercise of current.exercises) {
      if (steppedDown(exercise.exerciseId, profile, state.history, exercise.exerciseId === lead, exercise.setup)) down[exercise.exerciseId] = true;
    }
    return down;
  }, [profile, current, state.history]);
  const recap = recapId ? state.history.find((workout) => workout.id === recapId) ?? null : null;

  const storageNote =
    saveUi.kind === 'error'
      ? saveUi.message ?? 'The last change is not saved.'
      : `Records are stored in this browser. Last write: ${
          saveUi.kind === 'saved' ? 'verified' : 'no changes yet'
        }.`;

  /* ---------- actions ---------- */

  const patchProfile = (patch: Partial<Profile>) => {
    // (#359) Supersets on/off counts a change, not a tap on the side already chosen.
    if (patch.pairExercises !== undefined && profile && patch.pairExercises !== (profile.pairExercises !== false)) {
      track(patch.pairExercises ? 'supersets-on' : 'supersets-off');
    }
    setState((currentState) => updateProfile(currentState, patch));
  };

  const completeOnboarding = (nextProfile: Profile) => {
    setState((currentState) => ({
      ...revisePlan(currentState, nextProfile),
      current: null,
      todayOverride: null,
    }));
    setTab('today');
  };

  /**
   * (#430) A real action on the open workout: the update stamps `lastActiveAt` when (and only when) it
   * changed that same workout. Ticks, views, Ask and Preview never come through here.
   */
  const act = (updater: (currentState: AppState) => AppState) =>
    setState((previous) => withActivity(previous, updater(previous), stampNow(), pendingResume));

  /** One creation path for every start, so preview and logger can never disagree. */
  const sessionFor = (workout: ReturnType<typeof adaptWorkout>, link: SlotLink) =>
    createSession({
      id: uid(),
      name: workout.name,
      dayIndex: slot?.index ?? 0,
      // The link back to the slot is what makes completion advance once, and
      // only for the plan it was started under. A described day (#193) has none.
      ...link,
      exercises: startPairs(profile
        ? liveExercises(workout, profile, state.history)
        : toWorkoutExercises(workout), profile, workout.minutes),
      now: new Date().toISOString(),
      durationMin: workout.minutes,
    });

  /** `override`: today's override written in the same update (undefined leaves it as it is). */
  const beginSession = (workout: ReturnType<typeof adaptWorkout>, custom = false, override?: TodayOverride | null) => {
    const session = sessionFor(workout, slotLinkFor(state, custom));
    setState((currentState) => ({
      ...currentState,
      ...(override !== undefined ? { todayOverride: override } : {}),
      current: session,
    }));
    setView('train');
    track('workout-started', dayTypeOf(workout.name));
  };

  /**
   * (#430) Resume: the logger opens and the row shows again next time. Nothing about the workout is
   * written until the first real action, which books the time away into `pausedMs` (`withActivity`), so
   * opening and closing it without acting leaves it suspended.
   */
  const resumeWorkout = (override?: TodayOverride | null) => {
    const open = state.current;
    if (!open) return;
    setPendingResume(pendingResumeFor(open, Date.now()));
    if (override !== undefined) setState((currentState) => ({ ...currentState, todayOverride: override }));
    if (hiddenResume !== null) {
      writeHiddenResume(null);
      setHiddenResume(null);
    }
    setSheet({ kind: 'none' });
    setView('train');
  };

  /** The pending preview a start used is spent: the next preview is built fresh. */
  const settleStart = (intent: { override?: TodayOverride | null; proposalId?: string }) => {
    if (intent.override === undefined && intent.proposalId === undefined) return;
    if (intent.proposalId !== undefined) appliedProposalRef.current = intent.proposalId;
    else {
      proposalRevisionRef.current += 1;
      appliedProposalRef.current = null;
    }
    setPending(null);
    setPendingNotices([]);
  };

  /**
   * (#430) Every Start goes through here (Preview, the planner, an approved change). Starting the workout
   * that is already open resumes it (ruling 4a); an open workout with nothing in it is replaced quietly;
   * one with sets or notes asks on the start-conflict sheet first. Never loses a set on its own.
   */
  const requestStart = (
    next: Constraints,
    options: { override?: TodayOverride | null; proposalId?: string } = {},
  ): StartOutcome => {
    // A new session: fitted with the profile's pairs, which Start stores (#88).
    const workout = adaptFor(next, profile);
    if (workout.exercises.length === 0) {
      setNotice(problem('No movement in this workout can be done with that setup.'));
      return 'refused';
    }
    const custom = Boolean(next.focus);
    const open = state.current;
    if (open) {
      const link = slotLinkFor(state, custom);
      const draft = sessionFor(workout, link);
      const setup = draft.exercises.find((exercise) => exercise.setup)?.setup;
      const exerciseIds = draft.exercises.map((exercise) => exercise.exerciseId);
      if (isSameWorkout(open, link, { name: workout.name, minutes: workout.minutes, setup, exerciseIds })) {
        resumeWorkout(options.override);
        settleStart(options);
        return 'started';
      }
      if (sessionProgress(open).done > 0 || hasNotes(open)) {
        setSheet({ kind: 'none' });
        setStartIntent({ kind: 'start', next, nextName: workout.name, ...options });
        return 'conflict';
      }
    }
    beginSession(workout, custom, options.override);
    settleStart(options);
    return 'started';
  };

  const startWorkout = () => {
    requestStart(constraints);
  };

  /**
   * Skip the slot on offer. Explicit only: nothing skips because a date passed,
   * and a skip is recorded apart from history so it counts as no training.
   */
  const skipTodaySlot = () => {
    // (#430) Not offered while a workout is open: the open workout is still today's.
    if (!slot || current) return;
    const offered = cursorFor(state);
    setState((currentState) => skipCurrentSlot(currentState, new Date().toISOString(), offered));
    setNotice(done('Session skipped. Skips earn no progression.'));
  };

  /** (#430) Save and start: one update finishes the open workout (the plan moves once) and starts the next. */
  const saveAndStart = () => {
    const intent = startIntent;
    const open = state.current;
    setStartIntent(null);
    if (!intent || !open) return;
    const at = Date.now();
    const sets = sessionProgress(open).done;
    const id = open.id;
    track(sessionProgress(open).complete ? 'workout-finished' : 'workout-cut-short', dayTypeOf(open.name));
    if (intent.kind === 'switch') {
      const { option } = intent;
      const stamp = new Date(at).toISOString();
      setState((currentState) => {
        if (currentState.current?.id !== id) return currentState;
        const target = cursorFor(currentState).seq + option.offset;
        const saved = saveOpenWorkout(currentState, id, at);
        const left = target - cursorFor(saved).seq;
        return withoutCustomDay(left > 0 ? skipForward(saved, left, stamp) : saved);
      });
      setSheet({ kind: 'none' });
      setView('tabs');
      setTab('today');
      setNotice(done(`Saved ${setsLabel(sets)} from ${open.name}. ${option.name} is up.`));
      return;
    }
    const workout = adaptFor(intent.next, profile);
    if (workout.exercises.length === 0) {
      setNotice(problem('No movement in this workout can be done with that setup.'));
      return;
    }
    // Linked as the plan stood before the save; the same slot the save advances past starts unlinked.
    const link = unlinkedIfSameSlot(slotLinkFor(state, Boolean(intent.next.focus)), open);
    const session = sessionFor(workout, link);
    setState((currentState) => {
      if (currentState.current?.id !== id) return currentState;
      const saved = saveOpenWorkout(currentState, id, at);
      return {
        ...saved,
        ...(intent.override !== undefined ? { todayOverride: intent.override } : {}),
        current: session,
      };
    });
    settleStart(intent);
    setSheet({ kind: 'none' });
    setView('train');
    track('workout-started', dayTypeOf(workout.name));
    setNotice(done(`Saved ${setsLabel(sets)} from ${open.name}. ${workout.name} started.`));
  };

  /** (#430) Discard and start (after its own confirm when sets were logged): the open workout goes, nothing is saved. */
  const discardAndStart = () => {
    const intent = startIntent;
    const open = state.current;
    setStartIntent(null);
    if (!intent || !open) return;
    const id = open.id;
    if (intent.kind === 'switch') {
      const { option } = intent;
      setState((currentState) =>
        currentState.current?.id === id
          ? withoutCustomDay(skipForward(applyCancel(currentState, id), option.offset, new Date().toISOString()))
          : currentState,
      );
      setSheet({ kind: 'none' });
      setView('tabs');
      setTab('today');
      setNotice(done(`${option.name} is up. Skipped ${option.skips.join(', ')}; a skip earns no progression.`));
      return;
    }
    const workout = adaptFor(intent.next, profile);
    if (workout.exercises.length === 0) {
      setNotice(problem('No movement in this workout can be done with that setup.'));
      return;
    }
    const session = sessionFor(workout, slotLinkFor(state, Boolean(intent.next.focus)));
    setState((currentState) =>
      currentState.current?.id === id
        ? {
          ...currentState,
          ...(intent.override !== undefined ? { todayOverride: intent.override } : {}),
          current: session,
        }
        : currentState,
    );
    settleStart(intent);
    setSheet({ kind: 'none' });
    setView('train');
    track('workout-started', dayTypeOf(workout.name));
  };

  /** Fingerprint of everything a preview was built against. */
  const proposalBase = (): ProposalContext => ({
    sessionId: current?.id ?? null,
    revision: proposalRevisionRef.current,
    done: current ? sessionProgress(current).done : 0,
    historyLength: state.history.length,
    equipmentKey: [
      ...(profile?.equipment ?? []),
      ...(profile?.support ?? []),
      ...(profile?.exclusions ?? []),
    ].join(','),
  });

  /**
   * Review changes → start: refuse a preview built before intervening logging
   * or equipment changes, then persist today's adaptation and open the
   * session. A second approval of the same preview only navigates.
   */
  const acceptAdaptation = (proposal: Proposal) => {
    const decision = decideProposalApproval(proposal, proposalBase(), appliedProposalRef.current);
    if (decision === 'already-applied') {
      setView(current ? 'train' : 'tabs');
      return;
    }
    if (decision === 'stale') {
      setNotice(problem('That preview is out of date. Preview again to approve it.'));
      setView('tabs');
      setTab('today');
      setSheet({ kind: 'adjust' });
      return;
    }
    const next = proposal.constraints;
    const choice: EquipmentChoice = next.equipment;
    const approved: TodayOverride = {
      date: dayKey(new Date()),
      // The request, not the capped label: every screen re-derives the label (#17).
      minutes: next.minutes,
      equipment: choice === 'home' || choice === 'hotel' ? ['Dumbbell'] : [],
      support: [],
      appliedAt: new Date().toISOString(),
      choice,
      ...(next.focus ? { focus: next.focus } : {}),
      ...(next.skip ? { skip: next.skip } : {}),
    };
    // (#430) An approved change starts the day it describes, through the one start path: with a workout
    // open, the conflict sheet decides; the open workout itself is never rebuilt by a preview.
    if (requestStart(next, { override: approved, proposalId: proposal.id }) === 'started') setSheet({ kind: 'none' });
  };

  /** The described day (#193) a length or gear change keeps. */
  const describedDay = override?.focus ? { focus: override.focus, ...(override.skip ? { skip: override.skip } : {}) } : {};

  /**
   * (#148) Duration sheet choice. "This workout" sets today's override without
   * starting a session; picking the default length restores the original.
   * "Set as default" changes the profile length, as Settings already does.
   */
  const pickLength = (minutes: number, scope: LengthScope) => {
    if (!profile) return;
    const fallback = profile.sessionMinutes ?? 35;
    if (scope === 'default') {
      patchProfile({ sessionMinutes: minutes });
      if (override) restoreOriginal();
      else setSheet({ kind: 'none' });
      setNotice(done(`${minutes} min is now your default length.`));
      return;
    }
    // The saved setup is savedSetup(profile): 'bodyweight' for a no-gear profile, else 'home'.
    if (minutes === fallback && (constraints.equipment === 'home' || constraints.equipment === savedSetup(profile)) && !constraints.focus) {
      restoreOriginal();
      setNotice(done('Back to your program.'));
      return;
    }
    const choice: EquipmentChoice = constraints.equipment;
    setState((currentState) => ({
      ...currentState,
      todayOverride: {
        date: dayKey(new Date()),
        minutes,
        equipment: choice === 'home' || choice === 'hotel' ? ['Dumbbell'] : [],
        support: [],
        appliedAt: new Date().toISOString(),
        choice,
        ...describedDay,
      },
    }));
    proposalRevisionRef.current += 1;
    appliedProposalRef.current = null;
    setPending(null);
    setPendingNotices([]);
    setSheet({ kind: 'none' });
    setNotice(done(CHANGED_FOR_TODAY));
  };

  /** (#149) Today's equipment. Today only; the saved setup at the default length restores the original. */
  const pickSetup = (choice: EquipmentChoice) => {
    if (!profile) return;
    if ((choice === 'home' || choice === savedSetup(profile)) && constraints.minutes === (profile.sessionMinutes ?? 35) && !constraints.focus) {
      restoreOriginal();
      setNotice(done('Back to your gear.'));
      return;
    }
    setState((currentState) => ({
      ...currentState,
      todayOverride: {
        date: dayKey(new Date()),
        minutes: constraints.minutes,
        equipment: choice === 'home' || choice === 'hotel' ? ['Dumbbell'] : [],
        support: [],
        appliedAt: new Date().toISOString(),
        choice,
        ...describedDay,
      },
    }));
    proposalRevisionRef.current += 1;
    appliedProposalRef.current = null;
    setPending(null);
    setPendingNotices([]);
    setSheet({ kind: 'none' });
    setNotice(done(CHANGED_FOR_TODAY));
  };

  /**
   * (#149) On a day the current setup cannot train, name another day in the
   * split that it can, with its set count. Nothing is invented: each is adapted
   * from the user's own plan with today's constraints.
   */
  const alternativeDay = (() => {
    if (!profile || !slot || adapted.exercises.length > 0) return undefined;
    const fits = planSlots(state.plan)
      .filter((other) => other.id !== slot.id)
      .map((other) => ({ name: other.name, sets: adaptWorkout(todayProgram(profile, other, state.history, plainConstraints), plainConstraints, profile.exclusions ?? [], profile.goal, profile).totalSets }))
      .filter((other) => other.sets > 0);
    const chip = SETUPS[constraints.equipment].chip.toLowerCase();
    return fits.length
      ? fits.map((other) => `${other.name} works with ${chip}: ${other.sets} sets.`).join(' ') + ' Switch day to train it.'
      : `No day in your split works with ${chip}.`;
  })();

  /** (#193) The composer's chips before anything is said: today's gear and time, the planned day's areas. */
  const talkBase = useMemo(() => (slot ? baseTalk(constraints, slot.focus, profile ? isGymKit(profile) : false) : null), [slot, constraints, profile]);

  /** (#193) The day the chips build, from the same adaptation Start runs. */
  const talkPreview = (talk: TalkState) => {
    if (!profile || !slot) return null;
    const next = talkConstraints(talk, constraints.loads, slot.focus);
    const adaptedDay = adaptFor(next);
    return customDayPreview(talk, programFor(next), liveAdapted(adaptedDay, profile, state.history), profile, slot.focus);
  };

  /**
   * (#193) Approve the chips: save today's override and start exactly what the preview showed.
   * Chips equal to the planned day change only its gear and time, so that session moves the plan.
   */
  const startTalk = (talk: TalkState) => {
    if (!profile || !slot) return;
    const next = talkConstraints(talk, constraints.loads, slot.focus);
    const choice: EquipmentChoice = next.equipment;
    const plain = !next.focus && (choice === 'home' || choice === savedSetup(profile)) && next.minutes === (profile.sessionMinutes ?? 35);
    requestStart(next, {
      override: plain ? null : {
        date: dayKey(new Date()),
        minutes: next.minutes,
        equipment: choice === 'home' || choice === 'hotel' ? ['Dumbbell'] : [],
        support: [],
        appliedAt: new Date().toISOString(),
        choice,
        ...(next.focus ? { focus: next.focus } : {}),
        ...(next.skip ? { skip: next.skip } : {}),
      },
    });
  };

  /** (#150) Train another day in the split: forward skips through the existing guarded skip, never a catch-up. */
  const pickDay = (option: SwitchOption) => {
    if (option.offset === 0) {
      setSheet({ kind: 'none' });
      return;
    }
    // (#430) Switching with a workout open: one with sets or notes asks first (Save, Back or Discard); an
    // empty one closes quietly, as a Start would replace it.
    if (current && (sessionProgress(current).done > 0 || hasNotes(current))) {
      setSheet({ kind: 'none' });
      setStartIntent({ kind: 'switch', option });
      return;
    }
    const emptyId = current?.id;
    // A planned day picked here replaces a described one (#193).
    setState((currentState) => withoutCustomDay(skipForward(
      emptyId !== undefined ? applyCancel(currentState, emptyId) : currentState, option.offset, new Date().toISOString())));
    setSheet({ kind: 'none' });
    setNotice(done(`${option.name} is up. Skipped ${option.skips.join(', ')}; a skip earns no progression.`));
  };

  /**
   * (#296) Switch's "Or train something else": today's gear and time with the picked focus, through
   * the path Plan today with me runs (`talkConstraints` → `programFor` → `adaptFor`, lesson 9).
   */
  const switchPickFor = (picks: Picks) =>
    (profile && slot ? pickConstraints(picks, plainConstraints, slot.focus, profile.sessionMinutes ?? 35) : null);
  const previewPick = (picks: Picks) => {
    const next = switchPickFor(picks);
    if (!profile || !next) return null;
    return pickPreview(picks, next, programFor(next), liveAdapted(adaptFor(next, profile), profile, state.history), profile, slot?.name);
  };

  /**
   * (#296) Build the picked day: today's override carries its focus (no new keys), the plan cursor
   * stays (#220), and Today shows the day to Start. Picks equal to the planned day are the planned day.
   */
  const buildPick = (picks: Picks) => {
    const next = switchPickFor(picks);
    // (#430) Only today's override changes; an open workout stays as it is until a Start.
    if (!profile || !next) return;
    const choice: EquipmentChoice = next.equipment;
    const plain = !next.focus && (choice === 'home' || choice === savedSetup(profile)) && next.minutes === (profile.sessionMinutes ?? 35);
    if (plain) {
      restoreOriginal('Back to your program.');
      return;
    }
    setState((currentState) => ({
      ...currentState,
      todayOverride: {
        date: dayKey(new Date()),
        minutes: next.minutes,
        equipment: choice === 'home' || choice === 'hotel' ? ['Dumbbell'] : [],
        support: [],
        appliedAt: new Date().toISOString(),
        choice,
        ...(next.focus ? { focus: next.focus } : {}),
      },
    }));
    proposalRevisionRef.current += 1;
    appliedProposalRef.current = null;
    setPending(null);
    setPendingNotices([]);
    setSheet({ kind: 'none' });
    setNotice(done(CHANGED_FOR_TODAY));
  };

  /**
   * (#476) Apply what the split screen built. The composed week always gets stored, so Plan's week
   * strip reads the same rotation the split screen just showed (lesson 33). Today's own override
   * changes only when the lifter actually described something today (a chip or a typed word):
   * opening the split screen and pressing "Start with this plan" on an untouched preview changes
   * nothing about today's workout, only the week it sits inside.
   */
  const applySplitPlan = (result: { week: WeekPlan; focus?: MuscleGroup[]; skip?: MuscleGroup[]; shortOnTime: boolean }) => {
    if (!profile) return;
    const described = Boolean(result.focus?.length) || Boolean(result.skip?.length) || result.shortOnTime;
    const choice: EquipmentChoice = savedSetup(profile);
    setState((currentState) => ({
      ...currentState,
      weekPlan: result.week,
      ...(described ? {
        todayOverride: {
          date: dayKey(new Date()),
          // Short on time asks for a day the pairing engine actually treats as short (#88): capped
          // well under PAIRING_MAX_MINUTES, not just under today's usual length.
          minutes: result.shortOnTime ? Math.min(profile.sessionMinutes ?? 35, 30) : (profile.sessionMinutes ?? 35),
          equipment: choice === 'home' || choice === 'hotel' ? ['Dumbbell'] : [],
          support: [],
          appliedAt: new Date().toISOString(),
          choice,
          ...(result.focus ? { focus: result.focus } : {}),
          ...(result.skip ? { skip: result.skip } : {}),
        },
      } : {}),
    }));
    proposalRevisionRef.current += 1;
    appliedProposalRef.current = null;
    setPending(null);
    setPendingNotices([]);
    setView('tabs');
    setTab('plan');
    setNotice(done(described ? CHANGED_FOR_TODAY : 'This week is set.'));
  };
  /** (#296) "Sore or hurt? Plan today with me": Switch closes and the planner opens at its first question. */
  const [planTodayAsk, setPlanTodayAsk] = useState(0);
  const openPlanToday = () => {
    track('plan-today');
    setSheet({ kind: 'none' });
    setPlanTodayAsk((count) => count + 1);
  };

  /** A described session (#193) has no planned work to restore into; it is finished or discarded instead. */
  const describedSession = Boolean(current && isDescribedSession(current));
  /** (#297) Plan's Edit: Settings, scrolled to its Training group. */
  const openTrainingSettings = () => {
    setSheet({ kind: 'settings' });
    requestAnimationFrame(() => document.getElementById('settings-training')?.scrollIntoView({ block: 'start' }));
  };

  /** (#430, ruling 4a) Today's override goes; an open workout is never rebuilt by it. */
  const restoreOriginal = (message = 'Back to your plan.') => {
    setState((currentState) => ({ ...currentState, todayOverride: null }));
    proposalRevisionRef.current += 1;
    appliedProposalRef.current = null;
    setPending(null);
    setPendingNotices([]);
    setSheet({ kind: 'none' });
    setNotice(done(message));
  };

  /** Show what a carry changed, with Undo; typing 1, 13, 135 into one set is one burst with one Undo. */
  const burstKey = (session: WorkoutRecord, exerciseIndex: number, burst: string) =>
    `${session.id}:${exerciseIndex}:${session.exercises[exerciseIndex]?.exerciseId}:${burst}`;
  /** The open burst for this key. Every edit opens its own burst and ends any other (#306 review 2). */
  const openBurst = (key: string) => (liveCarry !== null && liveCarry.key === key ? liveCarry : null);

  const announceCarry = (
    session: WorkoutRecord,
    exerciseIndex: number,
    burst: string,
    result: CarryResult,
    message: (carried: number[]) => string | null,
    jump?: { startKg: number; kg: number },
    edited?: CarryResult['previous'][number],
    origin?: CarryResult['previous'][number],
    stepped = false,
  ) => {
    const exercise = session.exercises[exerciseIndex];
    if (!exercise) return;
    const key = burstKey(session, exerciseIndex, burst);
    const open = openBurst(key);
    // The heads-up compares with the exercise's first prefill this session, not the last keystroke.
    const jumpKey = `${session.id}:${exerciseIndex}:${exercise.exerciseId}`;
    if (jump && jump.startKg > 0 && !jumpBase.current.has(jumpKey)) jumpBase.current.set(jumpKey, jump.startKg);
    const previous = open
      ? [...open.previous, ...result.previous.filter((p) => !open.previous.some((q) => q.index === p.index))]
      : result.previous;
    const followers = result.followers ?? { weight: [], reps: [] };
    const self = open ? open.edited : edited;
    const entry = {
      key, sessionId: session.id, exerciseIndex, exerciseId: exercise.exerciseId, previous, followers,
      mark: burstMark(result.session, exerciseIndex), edited: self, origin: open ? open.origin : origin,
      stepped: Boolean(open?.stepped) || stepped,
    };
    let text = message(previous.map((p) => p.index));
    // Undo has something to put back only while a set differs from what the burst found (#309 review 2):
    // a refused first keystroke, or one that types the old value back, says nothing.
    const sets = result.session.exercises[exerciseIndex]?.performed ?? [];
    const differs = (p: CarryResult['previous'][number]) =>
      sets[p.index] !== undefined && (Math.abs(sets[p.index].weight - p.weight) > 1e-9 || sets[p.index].reps !== p.reps);
    const undoable = previous.some((p) => sets[p.index]?.done === false && differs(p)) || (self !== undefined && differs(self));
    if (!undoable || text === null) {
      // Nothing to say, but the burst still opens (its followers fixed now, even if none), so a later
      // keystroke can never re-read them from a half-typed value. A cleared field drops a stale toast.
      setCarryUndo({ ...entry, message: '' });
      if (open !== null && open.message !== '' && notice?.text === open.message) setNotice(null);
      return;
    }
    if (result.carried.length === 0 && !self) {
      setCarryUndo({ ...entry, message: open !== null ? open.message : '', note: open?.note });
      return;
    }
    const mode = loadModeOf(exercise.exerciseId);
    const firstTime = !lastExercisePerformance(state.history, exercise.exerciseId, exercise.setup)?.done.length;
    const note = jump ? bigJumpNote(firstTime, jumpBase.current.get(jumpKey) ?? 0, jump.kg, unit, mode) : null;
    // Once per exercise: the burst that raised it keeps showing it while the jump holds.
    const warned = note !== null && (jumpWarned.current.get(jumpKey) ?? key) === key;
    if (warned) {
      jumpWarned.current.set(jumpKey, key);
      text = `${text}. ${note}`;
    }
    setCarryUndo({ ...entry, message: text, note: warned ? note : undefined });
    if (warned) setNotice(headsUp(text));
    else setNotice(done(text));
  };

  /**
   * `revert`: the keystroke was refused, or emptied the cell (#309 review 2). The open burst then ends
   * what it did: every set it carried goes back to what Undo would restore, and the edited set to the
   * value it held when the burst began (an emptied set not yet logged stays empty).
   */
  const updateSet = (exerciseIndex: number, setIndex: number, patch: Partial<PerformedSet>, how: SetEdit = {}) => {
    const { revert, prefill = 0, step = false } = how;
    const stamp = stampNow();
    const session = state.current;
    // Typing into one field of one set is a burst whose following sets were fixed at its first keystroke (#306).
    const field = patch.weight !== undefined ? 'weight' : 'reps';
    const open = session ? openBurst(burstKey(session, exerciseIndex, `${setIndex}:${field}`)) : null;
    const fixed = open?.followers;
    const before = session?.exercises[exerciseIndex]?.performed[setIndex];
    // (#327) Any edit ends a held jump's Heads-up; this cell's keystroke may raise it again below.
    if (held !== null) {
      setHeld(null);
      if (notice?.text === held.text) setNotice(null);
    }
    if (revert && session && before) {
      // Nothing open: a refused keystroke changed nothing, and an emptied logged set keeps its value.
      const origin = open?.origin ?? { index: setIndex, weight: before.weight, reps: before.reps };
      const keepsValue = revert === 'refused' || (before.done && (field === 'reps' || needsLoad(session.exercises[exerciseIndex].exerciseId)));
      if (open || keepsValue) {
        const target = keepsValue ? { [field]: origin[field] } : { [field]: 0 };
        const exerciseId = session.exercises[exerciseIndex].exerciseId;
        const previous = open?.previous ?? [];
        act((currentState) =>
          currentState.current
            ? { ...currentState, current: revertBurst(currentState.current, exerciseIndex, exerciseId, setIndex, target, previous, stamp) }
            : currentState,
        );
        const reverted = revertBurst(session, exerciseIndex, exerciseId, setIndex, target, previous, stamp);
        announceCarry(session, exerciseIndex, `${setIndex}:${field}`, { session: reverted, carried: [], previous: [], followers: fixed },
          () => null, undefined, before.done ? { index: setIndex, weight: before.weight, reps: before.reps } : undefined, origin, step);
        return;
      }
    }
    // (#327) A weight more than 10% over last time applies to this set only: everything this burst
    // carried goes back to its start-of-burst value, and a Heads-up offers "Apply to all".
    const typedKg = patch.weight;
    const exercise = session?.exercises[exerciseIndex];
    const jump = session && before && exercise && typedKg !== undefined && typedKg > 0
      ? overLastTime({ history: state.history, exerciseId: exercise.exerciseId, setup: exercise.setup, kg: typedKg, unit })
      : null;
    if (jump && session && before && exercise && typedKg !== undefined) {
      const exerciseId = exercise.exerciseId;
      // The carry this keystroke would make fixes the burst's followers and their start values.
      const would = editSet(session, exerciseIndex, setIndex, patch, stamp, fixed);
      const carried = open?.previous ?? [];
      const previous = [...carried, ...would.previous.filter((p) => !carried.some((q) => q.index === p.index))];
      act((currentState) =>
        currentState.current
          ? { ...currentState, current: revertBurst(currentState.current, exerciseIndex, exerciseId, setIndex, { weight: typedKg }, carried, stamp) }
          : currentState,
      );
      const heldSession = revertBurst(session, exerciseIndex, exerciseId, setIndex, { weight: typedKg }, carried, stamp);
      const followers = would.followers ?? { weight: [], reps: [] };
      const edited = open ? open.edited : before.done ? { index: setIndex, weight: before.weight, reps: before.reps } : undefined;
      const origin = open?.origin ?? { index: setIndex, weight: before.weight, reps: before.reps };
      // The burst stays open, silent, so the next keystroke keeps its followers (lesson 26).
      setCarryUndo({
        key: burstKey(session, exerciseIndex, `${setIndex}:weight`), message: '', sessionId: session.id, exerciseIndex, exerciseId,
        previous, followers, mark: burstMark(heldSession, exerciseIndex), edited, origin, stepped: Boolean(open?.stepped) || step,
      });
      const text = heldMessage({ kg: typedKg, percent: jump.percent, setIndex, unit, mode: loadModeOf(exerciseId) });
      setHeld({ text, sessionId: session.id, exerciseIndex, exerciseId, setIndex, kg: typedKg, followers: followers.weight, edited, origin,
        stepped: Boolean(open?.stepped) || step });
      setNotice(headsUp(text));
      return;
    }
    act((currentState) =>
      currentState.current
        ? { ...currentState, current: editSet(currentState.current, exerciseIndex, setIndex, patch, stamp, fixed, step).session }
        : currentState,
    );
    // The same pure edit on the rendered state names what was carried, for the toast and Undo.
    if (!session || !before) return;
    const result = editSet(session, exerciseIndex, setIndex, patch, stamp, fixed, step);
    const after = result.session.exercises[exerciseIndex].performed[setIndex];
    const moved = Math.abs(after.weight - before.weight) > 1e-9 ? 'weight' : 'reps';
    const exerciseId = session.exercises[exerciseIndex].exerciseId;
    // An edit to a logged set says so, with Undo, even when nothing follows it (#309).
    const edited = before.done ? { index: setIndex, weight: before.weight, reps: before.reps } : undefined;
    announceCarry(session, exerciseIndex, `${setIndex}:${field}`, result, (carried) => {
      // A cleared field keeps its burst but says nothing until a value is typed.
      const carriedText = (moved === 'weight' ? after.weight : after.reps) <= 0 ? null
        : carryMessage({ field: moved, kg: after.weight, reps: after.reps, carried, unit, mode: loadModeOf(exerciseId), seconds: setUnit(exerciseId) === 'seconds' });
      if (!before.done) return carriedText;
      return `Set ${setIndex + 1} updated${carriedText && carried.length > 0 ? `. ${carriedText}` : ''}`;
    // The heads-up compares with what set 1 showed when the burst began: its load, or the suggested
    // start an empty cell showed (#306), never a half-typed keystroke (#309 review 2).
    }, moved === 'weight' ? { startKg: (open?.origin ?? before).weight > 0 ? (open?.origin ?? before).weight : prefill, kg: after.weight } : undefined, edited,
    { index: setIndex, weight: before.weight, reps: before.reps }, step);
  };

  /**
   * (S15, #522 review 1) Cancel on the edit card: a plain restore of what the card opened on, never an
   * edit. No jump check, no carry, no toast; a held Heads-up or an open burst on this exercise ends with it.
   */
  const cancelSetEdit = (
    exerciseIndex: number, setIndex: number, exerciseId: string,
    from: { weight: number; reps: number }, opened: CarryResult['previous'],
  ) => {
    const stamp = stampNow();
    if (held !== null) {
      setHeld(null);
      if (notice?.text === held.text) setNotice(null);
    }
    const session = state.current;
    if (liveCarry !== null && session && liveCarry.sessionId === session.id && liveCarry.exerciseIndex === exerciseIndex) {
      setCarryUndo(null);
      if (liveCarry.message !== '' && notice?.text === liveCarry.message) setNotice(null);
    }
    act((currentState) =>
      currentState.current
        ? { ...currentState, current: cancelEdit(currentState.current, exerciseIndex, exerciseId, setIndex, from, opened, stamp) }
        : currentState,
    );
  };

  /** (#327) "Apply to all" on a held jump: it carries as #309 does, with Undo for every set it moved. */
  const applyHeldToAll = () => {
    const h = heldLive ? held : null;
    const session = state.current;
    if (!h || !session) return;
    const stamp = stampNow();
    const matches = (s: WorkoutRecord | null): s is WorkoutRecord =>
      s?.id === h.sessionId && s.exercises[h.exerciseIndex]?.exerciseId === h.exerciseId;
    act((currentState) =>
      matches(currentState.current)
        ? { ...currentState, current: carryWeight(currentState.current, h.exerciseIndex, h.followers, h.kg, stamp).session }
        : currentState,
    );
    setHeld(null);
    if (!matches(session)) return setNotice(null);
    const result = carryWeight(session, h.exerciseIndex, h.followers, h.kg, stamp);
    // The followers already hold their start-of-burst values (the hold put them back), so Undo restores
    // what Apply to all found, never undoing reps a logged set carried since (#182, #306; #327 review 1).
    const { previous } = result;
    const carriedText = result.carried.length > 0
      ? carryMessage({ field: 'weight', kg: h.kg, reps: 0, carried: result.carried, unit, mode: loadModeOf(h.exerciseId), seconds: false })
      : null;
    const text = h.edited ? `Set ${h.setIndex + 1} updated${carriedText ? `. ${carriedText}` : ''}` : carriedText;
    if (text === null) return setNotice(null);
    setCarryUndo({
      key: burstKey(session, h.exerciseIndex, `${h.setIndex}:weight`), message: text, sessionId: session.id,
      exerciseIndex: h.exerciseIndex, exerciseId: h.exerciseId, previous, followers: { weight: h.followers, reps: [] },
      mark: burstMark(result.session, h.exerciseIndex), edited: h.edited, origin: h.origin, stepped: h.stepped,
    });
    setNotice(done(text));
  };

  /** "Set all remaining sets to…" from the exercise menu (#306). */
  const setAllRemaining = (exerciseIndex: number, exerciseId: string, value: { weight: number; reps: number }) => {
    const stamp = stampNow();
    const session = state.current;
    if (held !== null) {
      setHeld(null);
      if (notice?.text === held.text) setNotice(null);
    }
    if (!session || session.exercises[exerciseIndex]?.exerciseId !== exerciseId) return;
    act((currentState) =>
      currentState.current?.exercises[exerciseIndex]?.exerciseId === exerciseId
        ? { ...currentState, current: setRemaining(currentState.current, exerciseIndex, value, stamp).session }
        : currentState,
    );
    const result = setRemaining(session, exerciseIndex, value, stamp);
    const first = session.exercises[exerciseIndex].performed.find((set) => !set.done);
    announceCarry(session, exerciseIndex, 'all', result, (carried) =>
      setAllMessage({ kg: value.weight, reps: value.reps, carried, unit, mode: loadModeOf(exerciseId), seconds: setUnit(exerciseId) === 'seconds' }),
      first ? { startKg: first.weight, kg: value.weight } : undefined);
  };

  /** (#372) This session's note on one exercise; blank removes it. Only this session changes. */
  const saveNote = (exerciseIndex: number, exerciseId: string, text: string) => {
    const before = state.current?.exercises[exerciseIndex];
    if (!before || before.exerciseId !== exerciseId) return;
    const after = cleanNote(text);
    if (after === before.note) return;
    act((currentState) => {
      if (!currentState.current) return currentState;
      const next = setExerciseNote(currentState.current, exerciseIndex, exerciseId, text);
      return next === currentState.current ? currentState : { ...currentState, current: next };
    });
    setNotice(done(after === undefined ? 'Note removed.' : 'Note saved for next time.'));
  };

  const undoLastCarry = () => {
    const undo = liveCarry;
    if (!undo) return;
    const stamp = new Date().toISOString();
    // (#371) A − or + burst is undone whole: the tapped set (not yet logged) goes back to where it began too.
    const previous = undo.stepped && undo.origin ? [undo.origin, ...undo.previous] : undo.previous;
    act((currentState) =>
      currentState.current?.id === undo.sessionId
        ? { ...currentState, current: undoCarry(currentState.current, undo.exerciseIndex, undo.exerciseId, previous, stamp, undo.edited) }
        : currentState,
    );
    setCarryUndo(null);
    setNotice(null);
  };

  /** (#557) Session rests with today's Change rest applied per exercise. */
  const shiftedRests = (session: WorkoutRecord, rests: number[]) => {
    const byId = restShift.sessionId === session.id ? restShift.byId : {};
    return rests.map((seconds, i) => Math.max(15, seconds + (byId[session.exercises[i]?.exerciseId] ?? 0)));
  };

  /** `weight`: the suggested start an empty cell showed (#309); it is written to that set as it is logged. */
  const logOneSet = (exerciseIndex: number, setIndex: number, exerciseId: string, weight?: number) => {
    const stamp = new Date().toISOString();
    // A logged set ends any carry burst: Undo must not reverse the reps #182 carries on log (#306).
    // Its toast goes with it, rather than staying up without the Undo it offered (#309 review 1); a
    // "Big jump" heads-up it carried stays, on its own, since the load it warns about is still there.
    if (liveCarry !== null && notice?.text === liveCarry.message) {
      if (liveCarry.note) setNotice(headsUp(liveCarry.note));
      else setNotice(null);
    }
    setCarryUndo(null);
    /** The session after this log, or null when it records nothing (a stale tap, skipped work, a repeat). */
    const applyLog = (currentState: AppState): WorkoutRecord | null => {
      const session = currentState.current;
      const exercise = session?.exercises[exerciseIndex];
      // A tap rendered against another exercise, or on work the user set aside, records nothing.
      if (!session || exercise?.exerciseId !== exerciseId || exercise.skipped) return null;
      // Rest by the exercise's role in the day, the same seconds the minutes were fitted with (#132); in a
      // superset the 30 s switch to its partner, or the pair's rest once a round is done (#88).
      const rest = restAfterLog(session, exerciseIndex,
        shiftedRests(session, sessionRests(session.exercises.map((item) => item.exerciseId), currentState.profile?.goal, session.durationMin)),
        storedPairs(session.exercises));
      // Only an empty load takes the suggestion; logSet then carries it to later empty sets (#182).
      const filled = weight !== undefined && weight > 0 && exercise.performed[setIndex]?.weight === 0
        ? updatePerformedSet(session, exerciseIndex, setIndex, { weight }, stamp) : session;
      // (#327 review 1) A held jump's set logs without carrying its load: "Applied to set N only" stays true
      // on a day whose later sets are still empty. Reps still carry.
      const holding = held !== null && heldLive && held.sessionId === session.id && held.exerciseIndex === exerciseIndex && held.setIndex === setIndex;
      const after = logSet(filled, exerciseIndex, setIndex, stamp, rest, { carryWeight: !holding });
      return after === session ? null : after;
    };
    act((currentState) => {
      const after = applyLog(currentState);
      return after ? { ...currentState, current: after } : currentState;
    });
    // (#557) The Undo strip, and the hold that keeps "Exercise done" on screen until Next, read from the
    // state this tap was rendered against; a log that records nothing sets neither.
    const before = state.current;
    const after = before ? applyLog(state) : null;
    if (before && after) {
      const hold = nextHold({ before, after, exerciseIndex, setIndex, pairs: storedPairs(before.exercises) });
      setDoneHold(hold);
      setLogUndo(captureLogUndo(before, after, exerciseIndex, setIndex, Date.now(), hold !== null));
    }
  };

  /** (#557) Undo on the strip: the set, the values it carried and the rest timer go back as they were. */
  const undoLogged = () => {
    const undo = logUndo;
    if (!undo) return;
    act((currentState) => {
      const restored = currentState.current ? undoLog(currentState.current, undo) : null;
      return restored ? { ...currentState, current: restored } : currentState;
    });
    setLogUndo(null);
    setDoneHold(null);
  };

  /** (#557) Next after "Exercise done": the screen moves on, and there is no Undo past this. */
  const nextExercise = () => {
    const key = `${current?.id}|${current?.restStartedAt}`;
    setNextTapped(key);
    try { sessionStorage.setItem('fitbod.holdNext', key); } catch { /* private mode: the hold just returns after a reload */ }
    setDoneHold(null);
    setLogUndo(null);
  };

  /** (#557) The Change rest sheet: -30 s, planned or +30 s for this exercise today; a running rest moves with it. */
  const changeRest = (exerciseId: string, shift: number) => {
    const sessionId = current?.id ?? '';
    const old = restShift.sessionId === sessionId ? restShift.byId[exerciseId] ?? 0 : 0;
    setRestShift({ sessionId, byId: { ...(restShift.sessionId === sessionId ? restShift.byId : {}), [exerciseId]: shift } });
    const delta = shift - old;
    if (delta === 0) return;
    act((currentState) => currentState.current?.restStartedAt
      ? { ...currentState, current: extendRest(currentState.current, delta) } : currentState);
  };

  const closeSheet = () => setSheet({ kind: 'none' });

  /** Confirmation only asks when work is still outstanding. */
  const requestFinish = () => {
    if (current) {
      const progress = sessionProgress(current);
      if (progress.total > 0 && progress.pending === 0) {
        saveFinish();
        return;
      }
    }
    setSheet({ kind: 'finish' });
  };

  /**
   * `atLastActivity` (#430): Save from the row's `...` or Ask's Finish ends the workout at its last real
   * action, so time away is left out of duration, recap and recovery. The logger's Finish ends it now.
   */
  const saveFinish = (atLastActivity = false) => {
    if (!current) return;
    const progress = sessionProgress(current);
    // Nothing logged: the same path as End workout (#397, lesson 9).
    if (progress.done === 0) return endEmptySession();
    const early = progress.done < progress.total;
    const id = current.id;
    track(early ? 'workout-cut-short' : 'workout-finished', dayTypeOf(current.name));
    const at = Date.now();
    // (#430) Save from the menu ends at last activity, which already leaves the time away out. The logger's
    // Finish ends now, so a Resume's time away not yet booked goes into pausedMs first; never both.
    setState((previous) => finishOpenWorkout(previous, id, at, { atLastActivity, early, pending: pendingResume }));
    setRecapId(id);
    setSheet({ kind: 'none' });
    setView('recap');
    // (#333) Part of the workout was dropped, so a partial save is a Heads-up, not a Done tick.
    if (early) {
      setNotice(headsUp(
        progress.skipped > 0
          ? 'Saved the completed sets. The rest was not recorded.'
          : 'Saved the completed sets. Unfinished work was not recorded.',
      ));
    } else {
      setNotice(done('Workout saved.'));
    }
  };

  /** An empty session on Finish: close it and move the plan to the next day, recorded as a skip (#184). */
  const skipFromSession = () => {
    if (!current || !slot || current.slotSeq === undefined) return;
    const offered = cursorFor(state);
    const id = current.id;
    const next = nextSlotName;
    setState((currentState) => skipCurrentSlot(applyCancel(currentState, id), new Date().toISOString(), offered));
    setSheet({ kind: 'none' });
    setView('tabs');
    setTab('today');
    setNotice(done(`${slot.name} skipped${next ? `; ${next} is next` : ''}. Skips earn no progression.`));
  };

  const discardSession = () => {
    if (!current) return;
    const sets = sessionProgress(current).done;
    setState((currentState) => applyCancel(currentState, current.id));
    setSheet({ kind: 'none' });
    setView('tabs');
    setTab('today');
    setNotice(done(sets > 0 ? `Workout discarded. ${setsLabel(sets)} deleted.` : 'Session discarded. Nothing was added to history.'));
  };

  /**
   * (#397) End a session with no sets logged: nothing to save, and the same day stays next. Notes on it
   * go with it, and the toast says so (#372).
   */
  const endEmptySession = () => {
    if (!current) return;
    const hadNotes = hasNotes(current);
    setState((currentState) => applyCancel(currentState, current.id));
    setSheet({ kind: 'none' });
    setView('tabs');
    setTab('today');
    setNotice(done(noSetsNotice(hadNotes)));
  };

  /**
   * (#430) Every Discard (the row's `...`, the Finish sheet): with no sets it goes at once; with sets it asks
   * with the count first, and only that confirm's Discard calls `discardSession`.
   */
  const requestDiscard = () => {
    if (!current) return;
    if (sessionProgress(current).done === 0) endEmptySession();
    else setSheet({ kind: 'discardWorkout' });
  };

  /** (#430) Hide for now: this device only, this workout id only. The workout stays open and can expire. */
  const hideResumeRow = () => {
    if (!current) return;
    writeHiddenResume(current.id);
    setHiddenResume(current.id);
    setSheet({ kind: 'none' });
    setNotice(done('Hidden on this phone. Resume it from Plan.'));
  };

  /** (#430) The centre button: Ask, always. It never starts, resumes or ends a workout. */
  const voiceAvailable = !voiceBlocked && voiceSupported();
  const canTalk = Boolean(slot && talkBase);
  const askToday = (kind: TalkAsk['kind'], text?: string, recognition?: SpeechRecognitionLike) => {
    setSheet({ kind: 'none' });
    if (!canTalk) {
      setNotice(problem('Set up your plan first, then ask about today.'));
      return;
    }
    askSeqRef.current += 1;
    setTalkAsk({ id: askSeqRef.current, kind, ...(text ? { text } : {}), ...(recognition ? { recognition } : {}) });
    setView('tabs');
    setTab('today');
  };
  // (#440) Armed right here, inside the real tap: WebKit needs `start()` (it drives `getUserMedia`)
  // inside the gesture itself. The centre Ask has no closer gesture to start from — TodayTalk's own
  // `ask` effect just hands this armed instance straight to VoiceSheet.
  const startVoiceAsk = () => {
    let armed: SpeechRecognitionLike | null;
    try {
      armed = armRecognition();
    } catch {
      setVoiceBlocked(true);
      setSheet({ kind: 'typedAsk' });
      return;
    }
    if (!armed) {
      setVoiceBlocked(true);
      setSheet({ kind: 'typedAsk' });
      return;
    }
    askToday('voice', undefined, armed);
  };
  const onAsk = () => {
    if (current) setSheet({ kind: 'ask' });
    else if (voiceAvailable && canTalk) startVoiceAsk();
    else setSheet({ kind: 'typedAsk' });
  };

  /** (#430) Ask's Log a set: back to the current set, the time away left out. */
  const askLogSet = () => resumeWorkout();
  /** (#432) Ask's Add exercise: the logger behind, the Add sheet over it. */
  const askAdd = () => {
    if (!current) return;
    resumeWorkout();
    setSheet({ kind: 'add' });
  };

  /** (#432) A library row after the open workout's last exercise; the plan and the current set stay. */
  const addFromLibrary = (id: string) => {
    const row = libraryExerciseById(id);
    const open = state.current;
    if (!row || !open || open.status !== 'active') return;
    act((currentState) =>
      currentState.current ? { ...currentState, current: addLibraryExercise(currentState.current, row) } : currentState,
    );
    closeSheet();
    setNotice(done(`${row.name} added to the end of ${open.name}.`));
  };

  /** (#432) An added row's optional note, typed in the logger: saved as it is typed, no toast. */
  const writeNote = (exerciseIndex: number, exerciseId: string, text: string) => {
    act((currentState) => {
      if (!currentState.current) return currentState;
      const next = setExerciseNote(currentState.current, exerciseIndex, exerciseId, text);
      return next === currentState.current ? currentState : { ...currentState, current: next };
    });
  };

  /** (#430) Ask's Swap: the logger, with the swap sheet on the exercise up next. */
  const askSwap = () => {
    if (!current) return;
    const index = pendingExerciseIndex(current);
    if (index < 0) return;
    resumeWorkout();
    setSheet({ kind: 'swap', exerciseIndex: index });
  };

  const correctSet = (
    workoutId: string,
    exerciseIndex: number,
    setIndex: number,
    patch: Partial<PerformedSet>,
    refused?: string,
  ) => {
    // A refused history load or reps arrives as the focus value the field reverts to; say why (#101, #109).
    if (refused) setNotice(problem(refused));
    setState((currentState) =>
      applyCorrection(currentState, workoutId, exerciseIndex, setIndex, patch, new Date().toISOString()),
    );
  };

  const deleteWorkout = (id: string) => {
    closeSheet();
    setState((currentState) => ({
      ...currentState,
      history: currentState.history.filter((workout) => workout.id !== id),
    }));
    setNotice(done('Workout deleted.'));
  };

  /** (#520) Save a weigh-in; a second save on the same local day replaces that day's entry. */
  /** (Nutrition P1) A weight typed in Nutrition targets is a weigh-in like any other; the sheet stays open. */
  const saveNutritionWeight = (weightKg: number) =>
    setState((currentState) => ({
      ...currentState,
      bodyLog: upsertEntry(currentState.bodyLog, { id: uid(), date: new Date().toISOString(), weightKg: Math.round(weightKg * 1000) / 1000 }),
    }));

  const saveBody = (entry: Omit<BodyEntry, 'id' | 'date'>) => {
    const at = new Date();
    closeSheet();
    setState((currentState) => ({
      ...currentState,
      bodyLog: upsertEntry(currentState.bodyLog, { id: uid(), date: at.toISOString(), ...entry }),
    }));
  };

  /** (#520) Skip this week's check-in: this Monday–Sunday week only. */
  const skipBodyWeek = () => {
    closeSheet();
    setState((currentState) => ({ ...currentState, bodyPromptSkippedWeek: weekKeyOf(new Date()) }));
  };

  /** (#307) × on Today's install note: this browser's choice, at most two dates. */
  const dismissInstall = () =>
    setState((currentState) => ({
      ...currentState,
      installNoteDismissals: dismissInstallNote(currentState.installNoteDismissals, new Date()),
    }));

  /** (#225) A file that left the app is a backup: the reminder counts it. */
  const recordBackup = () => {
    track('backup');
    setState((currentState) => ({ ...currentState, lastBackupAt: new Date().toISOString() }));
  };

  /** (#225) Same file as Export, through the Share sheet; a cancel or failure records nothing. */
  const backupNow = async (): Promise<{ ok: boolean; message: string | null }> => {
    const result = await shareBackup(serializeExport(state, undefined, nutritionForExport(nutritionRef.current)), exportFilename(), {
      nav: typeof navigator === 'undefined' ? undefined : navigator,
      download: downloadText,
    });
    // Returned too, for a sheet that covers the notice (#263).
    const message = result.ok ? (result.via === 'share' ? 'Backup shared.' : 'Backup downloaded.') : result.message ?? null;
    if (result.ok) recordBackup();
    if (message && result.ok) setNotice(done(message));
    else if (message) setNotice(problem(message));
    return { ok: result.ok, message };
  };

  /** (#263) Erase this browser's data, then boot as a first launch; a refusal is returned to the sheet. */
  const startOver = () => {
    const result = startOverErase(state);
    if (result.ok) {
      applyStoredTheme(); // (#484) Start over returns Appearance to System
      onStartOver();
    }
    return result;
  };

  /** (#477) Parses the chosen file and stages it; nothing merges until confirmRestore. */
  const chooseRestoreFile = async (file: File | undefined, fromSplash: boolean) => {
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      setNotice(problem('The file could not be read. Nothing changed.'));
      return;
    }
    const parsed = parseState(text);
    if (!parsed.ok) {
      setNotice(problem(`Restore rejected: ${parsed.error}`));
      return;
    }
    setPendingNutrition(readBackupNutrition(text));
    setPendingRestore({ filename: file.name, state: parsed.state, fromSplash });
  };

  /** (#477) Cancel discards the staged file; current state is untouched. */
  const cancelRestore = () => setPendingRestore(null);

  /** (#477) The merge restore always ran, now only once the lifter taps Confirm restore. */
  const confirmRestore = () => {
    if (!pendingRestore) return;
    const merged = mergeImport(state, pendingRestore.state);
    setState({ ...merged.state, todayOverride: state.todayOverride ?? null });
    const backupNutrition = pendingNutrition;
    const nutritionMerged = backupNutrition ? changeNutrition((local) => mergeNutrition(local, backupNutrition)) : false;
    setNotice(done(
      `Restored ${merged.summary.newWorkouts} workout${merged.summary.newWorkouts === 1 ? '' : 's'}; ${merged.summary.duplicateWorkouts} already present.` +
        (merged.summary.activeSessionConflict
          ? ' Kept the open session with more logged sets.'
          : '') +
        // (#430) The backup's own different open workout is saved, never dropped, and the person is told.
        (merged.summary.backupSessionSavedSets
          ? ` Saved ${setsLabel(merged.summary.backupSessionSavedSets)} from the backup's open workout to Progress; your open workout stays open.`
          : '') +
        (nutritionMerged ? ' Nutrition merged.' : '') +
        // Restore must not drop an answer the backup simply predates, and it
        // must say so rather than keeping it quietly.
        (merged.summary.feedbackPreserved > 0
          ? ` Kept feedback on ${merged.summary.feedbackPreserved} workout${
              merged.summary.feedbackPreserved === 1 ? '' : 's'
            } the backup lacked.`
          : ''),
    ));
    if (pendingRestore.fromSplash && merged.state.profile) setShowSplash(false);
    setPendingRestore(null);
  };

  const swapExercise = (exerciseIndex: number, nextExerciseId: string) => {
    if (!profile) return;
    const target = EXERCISES.find((exercise) => exercise.id === nextExerciseId);
    if (!target) return;
    // The replacement's own prescription only; the session action decides how
    // many sets it receives and keeps every completed set where it is. A
    // program movement with nothing logged keeps the program's own numbers,
    // so a swap-back cannot render as bodyweight with a first-time target.
    const swapped = state.current?.exercises[exerciseIndex]?.exerciseId;
    const lead = state.current !== null && swapped !== undefined && leadSlotIds(state.current.exercises).includes(swapped);
    const candidate = swapCandidateFor(target, profile, state.history, state.current, lead, state.current?.exercises[exerciseIndex]?.setup);
    const noteDropped = swapDropsNote(state.current?.exercises[exerciseIndex]);
    act((currentState) =>
      currentState.current
        ? { ...currentState, current: swapPendingExercise(currentState.current, exerciseIndex, candidate) }
        : currentState,
    );
    setSheet({ kind: 'none' });
    setNotice(done(swapNotice(target.name, noteDropped)));
  };

  const skipCurrentExercise = (exerciseIndex: number) => {
    const removed = removeTodayNotice(current?.exercises[exerciseIndex]);
    act((currentState) => {
      if (!currentState.current) return currentState;
      const skipped = skipExercise(currentState.current, exerciseIndex);
      return skipped === currentState.current ? currentState : { ...currentState, current: skipped };
    });
    setNotice(done(removed));
  };

  // (#369) Later: the same skip as Remove today's remaining work, in one tap, with an Undo on its toast.
  const laterExercise = (exerciseIndex: number) => {
    const session = state.current;
    const exercise = session?.exercises[exerciseIndex];
    if (!session || !exercise) return;
    const message = `${exercise.name} moved to later.`;
    act((currentState) => {
      if (!currentState.current) return currentState;
      const skipped = skipExercise(currentState.current, exerciseIndex);
      return skipped === currentState.current ? currentState : { ...currentState, current: skipped };
    });
    setLaterUndo({ message, sessionId: session.id, exerciseIndex });
    setNotice(done(message));
  };

  const undoLater = () => {
    const undo = laterUndo;
    if (!undo) return;
    act((currentState) => {
      if (currentState.current?.id !== undo.sessionId) return currentState;
      const restored = unskipExercise(currentState.current, undo.exerciseIndex);
      return restored === currentState.current ? currentState : { ...currentState, current: restored };
    });
    setLaterUndo(null);
    setNotice(null);
  };

  // (#519) Got it or ×: the review leaves Today for the week and lives in Progress › Weeks; the toast offers Undo.
  const dismissReview = (week: string) => {
    const message = 'Saved to Progress › Weeks';
    setReviewedWeeks((list) => {
      const next = withReviewedWeek(list, week, true);
      writeReviewedWeeks(next);
      return next;
    });
    setReviewUndo({ message, week });
    setNotice(done(message));
  };

  const undoReview = () => {
    const undo = reviewUndo;
    if (!undo) return;
    setReviewedWeeks((list) => {
      const next = withReviewedWeek(list, undo.week, false);
      writeReviewedWeeks(next);
      return next;
    });
    setReviewUndo(null);
    setNotice(null);
  };

  const returnToExercise = (exerciseIndex: number) => {
    const name = current?.exercises[exerciseIndex]?.name ?? 'That exercise';
    act((currentState) => {
      if (!currentState.current) return currentState;
      // (#557) Add back: the exercise goes to the end of today's list, so nothing moves on screen.
      const restored = addBackExercise(currentState.current, exerciseIndex);
      return restored === currentState.current
        ? currentState
        : { ...currentState, current: restored };
    });
    // The exercises after it shift up one place: a held "Exercise done" follows its exercise, an Undo is let go.
    if (doneHold && doneHold.exerciseIndex > exerciseIndex) setDoneHold({ ...doneHold, exerciseIndex: doneHold.exerciseIndex - 1 });
    if (logUndo && logUndo.exerciseIndex > exerciseIndex) setLogUndo(null);
    setNotice(done(`${name} is back in today's session.`));
  };

  /**
   * Record the user's explicit choice. The answer is kept in state immediately
   * (so a failed write is recoverable and retryable), and the recap only calls
   * it saved once the persistence boundary has confirmed it. A stale id never
   * attaches an answer to another workout.
   */
  // (#330) Opening the sheet clears a leftover "Sent" or "Not sent" line; a send in flight keeps "Sending…".
  const openFeedback = (from: 'settings' | 'recap') => {
    if (!feedbackSending.current) setFeedbackStatus('idle');
    track('feedback');
    setSheet({ kind: 'feedback', from });
  };

  const saveFeedback = (workoutId: string, value: WorkoutFeedback | null) => {
    if (!state.history.some((workout) => workout.id === workoutId)) return;
    setFeedbackWrite({ key: `${workoutId}:${value ?? 'none'}`, kind: 'saving' });
    setState((currentState) => setWorkoutFeedback(currentState, workoutId, value));
  };

  /* ---------- render ---------- */

  if (recovery) {
    return (
      <PhoneFrame>
        <Recovery
          error={recovery.message}
          raw={recovery.raw}
          onDownload={() => {
            downloadText(recovery.raw, 'strength-original-state.json');
          }}
          onRestore={(next: AppState, summary: ImportSummary) => {
            // (#390, #395) Keep the unreadable original before the restore replaces it; no copy, no restore.
            if (!mayReplaceOriginal(recovery.raw)) return false;
            setState(next);
            // Corrupt data loads with no profile, so the splash was armed; a restored profile
            // opens straight on Today (#285).
            setShowSplash(opensOnSplash(next));
            setRecovery(null);
            setNotice(done(`Restored ${summary.newWorkouts} workouts.`));
            return true;
          }}
          onStartFresh={() => {
            if (!mayReplaceOriginal(recovery.raw)) return false;
            revisionRef.current = 0;
            forceSaveRef.current = true;
            setState({ ...EMPTY_STATE });
            setShowSplash(opensOnSplash(EMPTY_STATE));
            setRecovery(null);
            setNotice(done('Started with empty data.'));
            return true;
          }}
        />
      </PhoneFrame>
    );
  }

  // A resumed session must never wait behind the splash.
  if (showSplash && !current) {
    return (
      <PhoneFrame>
        {/* (#258) A rejected restore from the installed-app prompt must say why. */}
        {notice && notice.kind !== 'done' && (
          <div className="app-alerts">
            <MessageCard notice={notice} onDismiss={() => setNotice(null)} />
          </div>
        )}
        {toastUp && notice && <DoneToast notice={notice} screen="splash" />}
        <SplashScreen
          onStart={() => setShowSplash(false)}
          installed={typeof window !== 'undefined' && currentDevice().standalone}
          onRestore={(file) => void chooseRestoreFile(file, true)}
        />
        {pendingRestore && (
          <ConfirmSheet
            title={`Restore "${pendingRestore.filename}"?`}
            confirmLabel="Confirm restore"
            cancelLabel="Cancel"
            onConfirm={confirmRestore}
            onCancel={cancelRestore}
          >
            This replaces your current profile and plan with the backup's, and merges its workout history
            into yours. Nothing happens until you confirm.
          </ConfirmSheet>
        )}
      </PhoneFrame>
    );
  }

  if (!profile) {
    return (
      <PhoneFrame>
        <Onboarding onComplete={completeOnboarding} />
      </PhoneFrame>
    );
  }

  const recapLines = recap ? progressionLines(recap, profile, state.history, unit) : [];
  // (#430) The slight resume row (unless hidden on this device), and the one-time expiry note above it.
  const openDone = current ? sessionProgress(current).done : 0;
  const resumeRow = current && hiddenResume !== current.id ? (
    <ResumeRow workout={current} now={now} onResume={() => resumeWorkout()} onMore={() => setSheet({ kind: 'workoutMenu' })} />
  ) : null;
  const expiryLine = expiryNote ? (
    <ExpiryNote kind={expiryNote.kind} sets={expiryNote.sets} onDismiss={() => setExpiryNote(null)} />
  ) : null;
  const openRow = resumeRow || expiryLine ? <>{expiryLine}{resumeRow}</> : undefined;
  const activeScreen =
    view === 'train' && current ? (
      <TrainScreen
        session={shownCurrent ?? current}
        history={state.history}
        now={now}
        profileLoads={profile?.loads}
        rampLoads={loadOptions(constraints.equipment, constraints.loads)}
        calibrationLoads={confirmedLoads(constraints.equipment, constraints.loads)}
        experience={state.profile?.experience}
        targetNotes={targetNotes}
        rests={current ? shiftedRests(current, sessionRests(current.exercises.map((item) => item.exerciseId), profile?.goal, current.durationMin)) : []}
        plannedRests={current ? sessionRests(current.exercises.map((item) => item.exerciseId), profile?.goal, current.durationMin) : []}
        goal={profile?.goal}
        undo={undoShows(logUndo, current, now) ? logUndo : null}
        onUndo={undoLogged}
        holdIndex={shownHold ? shownHold.exerciseIndex : null}
        onNext={nextExercise}
        onChangeRest={changeRest}
        pairs={currentPairs}
        goHeavier={goHeavier}
        stepDowns={stepDowns}
        sore={override?.skip ?? []}
        unit={unit}
        onSkipRest={() =>
          act((currentState) =>
            currentState.current ? { ...currentState, current: endRest(currentState.current) } : currentState,
          )
        }
        onMinimize={() => {
          setView('tabs');
          setTab('today');
        }}
        onFinish={requestFinish}
        ask={{ onAsk, voiceBlocked: !voiceAvailable }}
        onUpdateSet={updateSet}
        onCancelEdit={cancelSetEdit}
        held={heldLive ? { exerciseIndex: held.exerciseIndex, setIndex: held.setIndex, text: held.text, onApply: applyHeldToAll, onDismiss: () => setNotice(null) } : null}
        onLogSet={logOneSet}
        onToggleRestPause={() => {
          const stamp = new Date().toISOString();
          act((currentState) =>
            currentState.current
              ? { ...currentState, current: toggleRestPause(currentState.current, stamp) }
              : currentState,
          );
        }}
        onReplace={(exerciseIndex) => { track('replace'); setSheet({ kind: 'swap', exerciseIndex }); }}
        onNote={writeNote}
        onLater={laterExercise}
        onOpenActions={(exerciseIndex, mode) =>
          setSheet({
            kind: 'actions',
            exerciseId: current?.exercises[exerciseIndex]?.exerciseId ?? '',
            exerciseIndex,
            mode,
          })
        }
        onReturn={returnToExercise}
      />
    ) : view === 'recap' && recap ? (
      <RecapScreen
        workout={recap}
        feedbackWrite={feedbackWrite}
        onFeedback={saveFeedback}
        onRetryFeedback={attemptSave}
        progression={recapLines}
        highlight={recapHighlight(recap, state.history, recapLines, unit, profile)}
        onViewHistory={() => {
          setView('tabs');
          setTab('progress');
        }}
        onBackToday={() => {
          setView('tabs');
          setTab('today');
        }}
        offerBackup={offerFirstBackup(state) && state.history.some((workout) => workout.id === recap.id)}
        onBackup={backupNow}
        onSendFeedback={() => openFeedback('recap')}
      />
    ) : view === 'library' ? (
      <LibraryScreen
        profile={profile}
        onSave={patchProfile}
        onBack={() => setView('tabs')}
      />
    ) : view === 'exercises' ? (
      <ExercisesScreen onBack={() => setView('tabs')} />
    ) : view === 'split' ? (
      <SplitScreen
        history={state.history}
        week={weekPlan}
        now={today}
        onApply={applySplitPlan}
        onChooseMyself={() => {
          setView('tabs');
          setTab('plan');
          setSheet({ kind: 'switch' });
        }}
        onBack={() => setView('tabs')}
      />
    ) : view === 'adapt' && pendingAdapted && pending ? (
      <AdaptScreen
        profile={profile}
        originalSets={todayDay.sets}
        adapted={
          profile ? liveAdapted(pendingAdapted, profile, state.history) : pendingAdapted
        }
        constraints={pending.constraints}
        described={pendingDescribed}
        // Before is what Today shows now; after is the change; both by the timer's model (#203).
        before={todayDay}
        after={todayGlance(pendingAdapted, null, false, profile?.goal, fitPairing)}
        notices={pendingNotices}
        unit={unit}
        loads={profile?.loads}
        history={state.history}
        onStart={() => acceptAdaptation(pending)}
        onEdit={() => {
          setView('tabs');
          setSheet({ kind: 'adjust' });
        }}
        onOpenSettings={() => {
          setView('tabs');
          setSheet({ kind: 'settings' });
        }}
        onKeep={() => {
          setPending(null);
          setPendingNotices([]);
          setView(current ? 'train' : 'tabs');
          setTab('today');
          setSheet({ kind: 'none' });
        }}
      />
    ) : (
      <>
        {tab === 'today' && (
          <TodayScreen
            profile={profile}
            program={program}
            slotLabel={slotLabel}
            // (#430) The open workout is still today's: it is finished or discarded, not skipped.
            onSkipSlot={current ? undefined : skipTodaySlot}
            adapted={liveProgram}
            equipment={constraints.equipment}
            adjusted={Boolean(override)}
            history={state.history}
            now={today}
            week={weekPlan}
            nextNames={nextNames}
            weeklyReview={todayReview ? (
              <WeeklyReviewCard
                review={todayReview}
                next={nextWeekPreview(state.history, today, daysPerWeek, nextNames, profile.sessionMinutes ?? 35)}
                onDismiss={() => dismissReview(todayReview.weekStart)}
              />
            ) : undefined}
            bodyCheckIn={checkInShown ? (
              <BodyCheckIn
                copy={checkInCopy(state.bodyLog, today, unit)}
                onAdd={() => setSheet({ kind: 'body' })}
                onSkip={skipBodyWeek}
              />
            ) : undefined}
            nutritionCard={nutrition.enabled ? (
              <NutritionCard
                totals={dayTotals(entriesOn(nutrition, todayKey))}
                targets={resolveTargets(nutrition, profile, state.bodyLog)?.targets ?? null}
                error={nutritionError}
                onOpen={() => setSheet({ kind: 'nutrition' })}
                onLog={() => setSheet({ kind: 'nutrition', view: 'quick' })}
                onSetUp={() => setSheet({ kind: 'nutrition', view: 'targets' })}
              />
            ) : showNutritionOffer({
              enabled: nutrition.enabled,
              offerDismissed: nutrition.offerDismissed,
              completedWorkouts: state.history.filter((workout) => workout.status === 'completed').length,
              workoutOpen: Boolean(current),
              checkInShown,
            }) ? (
              <NutritionOfferRow
                onSetUp={() => {
                  changeNutrition((prev) => ({ ...prev, enabled: true, offerDismissed: true }));
                  setSheet({ kind: 'nutrition', view: resolveTargets(nutrition, profile, state.bodyLog) ? 'day' : 'targets' });
                }}
                onDismiss={() => changeNutrition((prev) => ({ ...prev, offerDismissed: true }))}
              />
            ) : undefined}
            workoutOpen={Boolean(current)}
            logged={openDone}
            openRow={openRow}
            current={current}
            onPreview={() => setSheet({ kind: 'preview' })}
            onStart={() => startWorkout()}
            onResume={current ? () => resumeWorkout() : undefined}
            onAdjust={() => setSheet({ kind: 'adjust' })}
            onOpenLength={() => setSheet({ kind: 'length' })}
            onOpenGym={() => setSheet({ kind: 'gym' })}
            onOpenSwitch={slot ? () => { track('switch'); setSheet({ kind: 'switch' }); } : undefined}
            alternativeDay={alternativeDay}
            composer={slot && talkBase ? (
              <TodayTalk
                profile={profile}
                plannedName={slot.name}
                todayName={override ? program.name : undefined}
                plannedAreas={areasOf(slot.focus)}
                plannedFocus={slot.focus}
                savedGear={savedSetup(profile)}
                savedMinutes={profile.sessionMinutes ?? 35}
                base={talkBase}
                preview={talkPreview}
                onStart={startTalk}
                onActive={setComposing}
                openAsk={planTodayAsk}
                shade={bodyShade(state.history, today)}
                ask={talkAsk}
                onAskHandled={(id) => setTalkAsk((pendingAsk) => (pendingAsk?.id === id ? null : pendingAsk))}
                onMicBlocked={() => setVoiceBlocked(true)}
                nutritionLog={nutritionLog}
                reply={(message) => {
                  const food = readFoodLog(message);
                  if (food) return { kind: 'nutrition-log', result: food };
                  return coachReply(message, {
                  history: state.history,
                  now: new Date(),
                  unit: unitOf(profile),
                  daysPerWeek: profile.daysPerWeek,
                  plannedName: program.name,
                  today: todayExercises.map((exercise) => ({ name: exercise.name, sets: exercise.planned.length, reps: exercise.planned[0]?.reps ?? 0 })),
                  todayMinutes: todayDay.minutes,
                  });
                }}
              />
            ) : undefined}
            composing={composing}
            canRestore
            described={described}
            onWhy={() =>
              setSheet({ kind: 'why', exerciseId: todayExercises[0]?.exerciseId ?? '', exerciseIndex: 0 })
            }
            onRestore={() => restoreOriginal()}
            todayBar={todayOnly(state, today)}
            usualGear={usualGear(profile)}
            todayDiff={todayDiff(state, today)}
            onUndo={() => restoreOriginal(undoToast(profile))}
            onOpenSettings={() => setSheet({ kind: 'settings' })}
            onStartOver={() => setSheet({ kind: 'startOver', from: 'today' })}
            onOpenExercise={(exerciseId, exerciseIndex) => setSheet({ kind: 'actions', exerciseId, exerciseIndex })}
            onReviewChange={(change) => setSheet({ kind: 'confirm', change })}
            backup={backupReminder(state, today)}
            onBackup={backupNow}
            install={
              typeof window !== 'undefined' &&
              showInstallNote({
                device: currentDevice(),
                completedWorkouts: backupCount(state.history),
                sessionOpen: Boolean(state.current),
                dismissals: state.installNoteDismissals,
                now: today,
              })
            }
            onInstall={() => setSheet({ kind: 'install', from: 'today' })}
            onDismissInstall={dismissInstall}
            reminders={askReminders ? (
              <RemindersCard
                example={reminderCardExample ?? `Training today · ${reminderMinutes} min`}
                time={hourLabel(pushHour)}
                needsInstall={pushState === 'needs-install'}
                busy={pushBusy}
                onTurnOn={() => turnOnReminders('card')}
                onNotNow={() => notNowReminders(true)}
                onGotIt={() => notNowReminders(false)}
              />
            ) : undefined}
            message={notice?.kind === 'headsUp' ? notice.text : null}
            onDismissMessage={() => setNotice(null)}
            fresher={fresher}
            onPickFresher={pickDay}
            onKeepNext={() => slot && setKeptFresher(keepKey(slot.id, today))}
          />
        )}
        {tab === 'plan' && (
          <PlanScreen
            profile={profile}
            upcoming={upcoming}
            focus={slot?.focus}
            program={program}
            today={todayDay}
            todayIds={todayExercises.map((exercise) => exercise.exerciseId)}
            history={state.history}
            unit={unit}
            onOpenSettings={openTrainingSettings}
            onViewDay={(dayIndex) => setSheet({ kind: 'day', dayIndex })}
            onOpenLibrary={() => setView('library')}
            onOpenExercises={() => setView('exercises')}
            described={described}
            todayBar={todayOnly(state, today)}
            onUndo={() => restoreOriginal(undoToast(profile))}
            current={current}
            now={today}
            onResume={() => resumeWorkout()}
            skipped={skippedToday(state.slotSkips, cursorFor(state).revision, today)}
            explainer={planTipShown}
            onDismissExplainer={() => setPlanTipShown(false)}
            week={weekPlan}
            sequence={nextNames}
            todayName={override?.focus ? todayDay.name : undefined}
            onOpenSplit={() => setView('split')}
          />
        )}
        {tab === 'progress' && (
          <ProgressScreen
            history={state.history}
            unit={unit}
            loads={profile?.loads}
            onBackup={() => setSheet({ kind: 'backup' })}
            onCorrect={correctSet}
            onDelete={(workoutId) => setSheet({ kind: 'delete-workout', workoutId })}
            onFeedback={saveFeedback}
            // (#430) The same slight row as Today; the empty state loses its Resume and Finish buttons.
            openRow={openRow}
            openWorkout={current ? { name: current.name, sets: openDone } : null}
            // (#294) The empty state's one action: today's preview, as Today's Preview button.
            onStartToday={() => setSheet({ kind: 'preview' })}
            startDisabled={liveProgram.exercises.length === 0}
            weeks={<ReviewWeeks weeks={progressWeeks} reviewed={reviewedWeeks} />}
            body={
              <>
                <BodyTrendCard log={state.bodyLog} unit={unit} />
                <AddBodyButton onAdd={() => setSheet({ kind: 'body' })} />
              </>
            }
          />
        )}
        {tab === 'coach' && (
          <CoachScreen
            profile={profile}
            history={state.history}
            program={todayDay}
            onWhy={() =>
              setSheet({ kind: 'why', exerciseId: todayExercises[0]?.exerciseId ?? '', exerciseIndex: 0 })
            }
            onEdit={() => setSheet({ kind: 'settings' })}
          />
        )}
        {/* (#256) While the planner is open, its own action bar replaces the tab bar, as a sheet would. */}
        {!(tab === 'today' && composing) && <TabBar
          active={tab}
          onChange={(next) => {
            setTab(next);
            setView('tabs');
          }}
          ask={{ onAsk, voiceBlocked: !voiceAvailable }}
        />}
      </>
    );

  return (
    <PhoneFrame>
      {/* (#295) Problems sit at the top of the screen until resolved; a passing Heads-up joins them
          off Today (Today shows it in its own flow, one card at a time). */}
      {(conflict || (saveUi.kind === 'error' && !conflict) || (notice && !heldLive && (notice.kind === 'problem' || (notice.kind === 'headsUp' && !onToday)))) && (
        <div className="app-alerts">
          {conflict && (
            <NoticeCard
              kind="problem"
              title="Newer data in another tab."
              actions={<button className="notice-card__fix" onClick={() => window.location.reload()}>Reload</button>}
            >
              <p className="notice-card__body">{conflict} Reload to load the newer data, or export this tab first.</p>
            </NoticeCard>
          )}
          {saveUi.kind === 'error' && !conflict && (
            <NoticeCard
              kind="problem"
              title="Not saved."
              actions={
                <>
                  <button className="notice-card__fix" onClick={attemptSave}>Retry</button>
                  <button className="notice-card__alt" onClick={() => setSheet({ kind: 'settings' })}>Data</button>
                </>
              }
            >
              <p className="notice-card__body">{saveUi.message}</p>
            </NoticeCard>
          )}
          {/* (#327) A held jump's Heads-up shows under the row it was typed in, not up here. */}
          {notice && !heldLive && (notice.kind === 'problem' || (notice.kind === 'headsUp' && !onToday)) && (
            <MessageCard
              notice={notice}
              onDismiss={() => setNotice(null)}
              actions={liveCarry !== null && liveCarry.message === notice.text ? <button className="notice-card__fix" onClick={undoLastCarry}>Undo</button> : undefined}
            />
          )}
        </div>
      )}

      {activeScreen}

      {toastUp && notice && (
        <DoneToast
          notice={notice}
          screen={screen}
          top={onToday && !problemUp}
          action={liveCarry !== null && liveCarry.message === notice.text ? { label: 'Undo', onClick: undoLastCarry }
            : laterUndo !== null && laterUndo.message === notice.text ? { label: 'Undo', onClick: undoLater }
            : reviewUndo !== null && reviewUndo.message === notice.text ? { label: 'Undo', onClick: undoReview } : undefined}
        />
      )}

      {sheet.kind === 'nutrition' && profile && (
        <NutritionSheet
          nutrition={nutrition}
          today={todayKey}
          profile={profile}
          bodyLog={state.bodyLog}
          unit={unit}
          initial={sheet.view}
          prefill={sheet.prefill}
          error={nutritionError}
          onChange={changeNutrition}
          onSaveWeight={saveNutritionWeight}
          onClose={closeSheet}
        />
      )}
      {sheet.kind === 'body' && profile && (
        <BodyEntrySheet
          log={state.bodyLog}
          unit={unit}
          now={today}
          canSkip={checkInShown}
          onSave={saveBody}
          onSkip={skipBodyWeek}
          onClose={closeSheet}
        />
      )}
      {sheet.kind === 'length' && profile && (
        <DurationSheet
          options={lengthOptions(defaultProgram, constraints, profile.exclusions ?? [], profile.sessionMinutes ?? 35, (minutes) => programFor({ ...constraints, minutes }), profile.goal, fitPairing)}
          current={constraints.minutes}
          onClose={closeSheet}
          onPick={pickLength}
        />
      )}

      {sheet.kind === 'gym' && profile && (
        <GymSheet
          options={setupOptions(program, constraints, profile.exclusions ?? [], profile.goal, (choice) => (choice === 'home' && !constraints.focus ? homeProgram : programFor({ ...constraints, equipment: choice })), fitPairing)}
          current={constraints.equipment}
          dayName={program.name}
          savedGear={isGymKit(profile) ? 'full gym' : [...profile.equipment, ...profile.support].join(', ') || 'none'}
          gymKit={isGymKit(profile)}
          usual={savedSetup(profile)}
          onPick={pickSetup}
          onEditSaved={() => setSheet({ kind: 'settings' })}
          onClose={closeSheet}
        />
      )}

      {sheet.kind === 'switch' && profile && (
        <SwitchSheet
          options={switchOptions(profile, state, state.history, plainConstraints)}
          onPick={pickDay}
          onClose={closeSheet}
          preview={previewPick}
          recovery={recoveryLabels(state.history, today)}
          shade={bodyShade(state.history, today)}
          onBuild={buildPick}
          onPlanToday={openPlanToday}
          onChangeGear={() => setSheet({ kind: 'gym' })}
        />
      )}

      {sheet.kind === 'adjust' && (
        <AdjustSheet
          constraints={pending?.constraints ?? constraints}
          originalMinutes={program.minutes}
          unit={unit}
          profile={profile}
          onClose={() => {
            setPending(null);
            setPendingNotices([]);
            closeSheet();
          }}
          onPreview={(next, notices) => {
            setPending(createProposal(next, proposalBase()));
            setPendingNotices(withCeiling(notices, adaptFor(next)));
            setSheet({ kind: 'none' });
            setView('adapt');
          }}
        />
      )}

      {sheet.kind === 'confirm' && (
        <Sheet title={sheet.change.title} onClose={closeSheet}>
          <ConfirmChange
            change={sheet.change}
            onConfirm={(patch) => {
              closeSheet();
              patchProfile(patch);
            }}
            onCancel={closeSheet}
          />
        </Sheet>
      )}

      {sheet.kind === 'delete-workout' && (
        <ConfirmSheet
          title="Delete this workout?"
          confirmLabel="Delete workout"
          cancelLabel="Keep workout"
          onConfirm={() => deleteWorkout(sheet.workoutId)}
          onCancel={closeSheet}
        >
          It is removed from your history and progress. This cannot be undone.
        </ConfirmSheet>
      )}

      {/* (#477) Hidden while a restore is staged: the confirm card below replaces it so only one
          Sheet is ever mounted at once (two open Sheets fight over which siblings are inert). */}
      {sheet.kind === 'settings' && state.profile && !pendingRestore && (
        <SettingsSheet
          profile={state.profile}
          onChange={patchProfile}
          onBackup={backupNow}
          onRestore={(file) => void chooseRestoreFile(file, false)}
          onStartOver={() => setSheet({ kind: 'startOver' })}
          onInstall={() => setSheet({ kind: 'install', from: 'settings' })}
          onFeedback={() => openFeedback('settings')}
          onClose={closeSheet}
          storageNote={storageNote}
          nutrition={
            <NutritionSettings
              enabled={nutrition.enabled}
              onToggle={(on) => changeNutrition((prev) => ({ ...prev, enabled: on, ...(on ? { offerDismissed: true } : {}) }))}
              onTargets={() => setSheet({ kind: 'nutrition', view: 'targets' })}
              onFavorites={() => setSheet({ kind: 'nutrition', view: 'favorites' })}
            />
          }
          reminders={
            <RemindersSettings
              availability={pushState}
              hour={pushHour}
              nudge={askState.nudge !== false}
              weekdays={plannedWeekdayNames(weekPlan, reminderDays)}
              blocked={typeof navigator === 'undefined' ? blockedNote({ userAgent: '', touchPoints: 0 }) : blockedNote({ userAgent: navigator.userAgent, touchPoints: navigator.maxTouchPoints ?? 0 })}
              busy={pushBusy}
              onTurnOn={() => turnOnReminders('settings')}
              onTurnOff={turnOffReminders}
              onHour={(hour) => setAskState((prev) => ({ ...prev, hour }))}
              onNudge={(nudge) => setAskState((prev) => ({ ...prev, nudge }))}
            />
          }
        />
      )}

      {sheet.kind === 'feedback' && (
        <FeedbackSheet
          draft={feedbackDraft}
          status={feedbackStatus}
          onDraft={(draft) => {
            if (feedbackSending.current) return;
            setFeedbackDraft(draft);
            setFeedbackStatus('idle');
          }}
          onSend={() => {
            if (feedbackSending.current || !feedbackDraft.message.trim()) return;
            feedbackSending.current = true;
            setFeedbackStatus('sending');
            const sent = feedbackDraft;
            let store: Storage | null = null;
            try {
              store = globalThis.localStorage ?? null;
            } catch {
              // Blocked storage: the note still goes with an ID for this send.
            }
            void sendFeedback({
              ...sent,
              appVersion: appVersion(),
              screen: sheet.from,
              device: deviceKind(currentDevice()),
              workoutCount: finishedWorkouts(state.history).length,
              testerId: testerId(store),
            }).then((result) => {
              feedbackSending.current = false;
              if (result.ok) {
                // Fields are read-only while sending; the guard still never clears a different note.
                setFeedbackDraft((current) => (current.message === sent.message ? { ...current, message: '' } : current));
                setFeedbackStatus('sent');
              } else {
                setFeedbackStatus('failed');
              }
            }).catch(() => {
              // (#330) A rejected send ends as "Not sent" with the text kept, never stuck read-only.
              feedbackSending.current = false;
              setFeedbackStatus('failed');
            });
          }}
          onClose={sheet.from === 'settings' ? () => setSheet({ kind: 'settings' }) : closeSheet}
        />
      )}

      {sheet.kind === 'install' && typeof window !== 'undefined' && installGuide(currentDevice()) && (
        <InstallSheet
          guide={installGuide(currentDevice())!}
          workouts={backupCount(state.history)}
          onBackup={backupNow}
          onClose={sheet.from === 'settings' ? () => setSheet({ kind: 'settings' }) : closeSheet}
        />
      )}

      {sheet.kind === 'backup' && (
        <BackupSheet
          workouts={backupCount(state.history)}
          lastBackupAt={state.lastBackupAt}
          onBackup={backupNow}
          onClose={closeSheet}
        />
      )}

      {/* (#477) Staged by chooseRestoreFile from either Settings or the splash restore link; nothing
          merges until Confirm restore. Independent of sheet.kind so it can sit over Settings too. */}
      {pendingRestore && (
        <ConfirmSheet
          title={`Restore "${pendingRestore.filename}"?`}
          confirmLabel="Confirm restore"
          cancelLabel="Cancel"
          onConfirm={confirmRestore}
          onCancel={cancelRestore}
        >
          This replaces your current profile and plan with the backup's, and merges its workout history
          into yours. Nothing happens until you confirm.
        </ConfirmSheet>
      )}

      {sheet.kind === 'startOver' && (
        <StartOverSheet
          sessionOpen={Boolean(state.current)}
          lastBackupAt={state.lastBackupAt}
          onBackup={backupNow}
          onErase={startOver}
          onClose={() => setSheet(sheet.from === 'today' ? { kind: 'none' } : { kind: 'settings' })}
        />
      )}

      {sheet.kind === 'actions' &&
        (() => {
          // (#430) From the logger, the open workout's exercises; from Today, the plan's (ruling 4a).
          const inSession = view === 'train' && current !== null;
          const list = inSession ? current.exercises : todayExercises;
          const exercise = list[sheet.exerciseIndex];
          // A shifted segment or a discarded session closes the menu rather than
          // letting an action land on whichever exercise now sits at that index.
          if (!exercise || exercise.exerciseId !== sheet.exerciseId || !profile) return null;
          const pending = exercise.performed.filter((set) => !set.done).length;
          const doneSets = exercise.performed.filter((set) => set.done).length;
          return (
            <ExerciseActionsSheet
              exerciseId={exercise.exerciseId}
              exerciseName={exercise.name}
              exerciseIndex={sheet.exerciseIndex}
              exerciseCount={list.length}
              initialMode={sheet.mode}
              planned={exercise.planned}
              pending={pending}
              done={doneSets}
              history={state.history}
              unit={unit}
              profile={profile}
              inSession={inSession}
              skipped={Boolean(exercise.skipped)}
              onReplace={isLibraryId(exercise.exerciseId) ? undefined : () => { track('replace'); setSheet({ kind: 'swap', exerciseIndex: sheet.exerciseIndex }); }}
              onSaveProfile={(patch) => {
                // Closing first: a saved preference can reorder today's preview under the sheet.
                closeSheet();
                patchProfile(patch);
                setNotice(done('Saved for future workouts. Logged sets are unchanged.'));
              }}
              onRemoveToday={() => {
                const index = sheet.exerciseIndex;
                closeSheet();
                skipCurrentExercise(index);
              }}
              onReturn={() => {
                const index = sheet.exerciseIndex;
                closeSheet();
                returnToExercise(index);
              }}
              remaining={exercise.performed.find((set) => !set.done)}
              onSetAll={(value) => setAllRemaining(sheet.exerciseIndex, sheet.exerciseId, value)}
              note={exercise.note}
              onSaveNote={(text) => saveNote(sheet.exerciseIndex, sheet.exerciseId, text)}
              onLater={inSession && canMoveLater(current, sheet.exerciseIndex) ? () => {
                const index = sheet.exerciseIndex;
                closeSheet();
                laterExercise(index);
              } : undefined}
              onClose={closeSheet}
            />
          );
        })()}

      {sheet.kind === 'why' &&
        (() => {
          const exercise = todayExercises[sheet.exerciseIndex];
          if (!exercise || exercise.exerciseId !== sheet.exerciseId) return null;
          return (
            <WhySheet
              exerciseId={exercise.exerciseId}
              exerciseName={exercise.name}
              planned={exercise.planned}
              history={state.history}
              unit={unit}
              loads={profile?.loads}
              reason={targetNotes[exercise.exerciseId]}
              setup={liveProgram.setup}
              prescription={profile && targetPrescription(exercise.exerciseId, profile, state.history,
                exercise.exerciseId === leadCompoundId(liveProgram.exercises.map((item) => item.exerciseId)), liveProgram.setup)}
              onClose={closeSheet}
            />
          );
        })()}

      {(sheet.kind === 'day' || sheet.kind === 'preview') && (
        <DaySheet
          name={todayDay.name}
          minutes={todayDay.minutes}
          approx={todayDay.approx}
          exercises={todayExercises}
          pairs={sessionPairs(todayExercises, profile, adapted.minutes)}
          unit={unit}
          history={state.history}
          loads={profile?.loads}
          // (batch1-5) Preview and Plan's View share one primary: Start workout, or Resume workout when one is open.
          // A preview start with a workout open resumes the same day or asks (#430).
          onStart={current && sheet.kind === 'day' ? () => { closeSheet(); resumeWorkout(); } : () => { closeSheet(); startWorkout(); }}
          startLabel={current ? 'Resume workout' : 'Start workout'}
          onClose={closeSheet}
        />
      )}

      {sheet.kind === 'finish' && current && (
        <FinishSheet
          done={sessionProgress(current).done}
          total={sessionProgress(current).total}
          onSave={() => saveFinish()}
          onContinue={closeSheet}
          // (#397) With no sets logged this is End workout: the same day stays next. (#430) With sets it
          // reaches the same named confirm as the row's Discard (Cancel focused); only that removes sets.
          onDiscard={requestDiscard}
          onClose={closeSheet}
          // A described day (#193) has no slot to skip; ending it leaves the planned day next.
          nextName={current.slotSeq === undefined ? undefined : nextSlotName}
          onSkip={skipFromSession}
        />
      )}

      {sheet.kind === 'swap' && current &&
        (() => {
          const exercise = current.exercises[sheet.exerciseIndex];
          if (!exercise) return null;
          const meta = exerciseById(exercise.exerciseId);
          // The rest of today's workout: never offer a duplicate, an incompatible pair, or a third of a pattern (#177).
          const inDay = current.exercises
            .filter((_, index) => index !== sheet.exerciseIndex)
            .map((item) => exerciseById(item.exerciseId))
            .filter((item): item is NonNullable<typeof item> => item !== undefined);
          // A described day's swaps keep its skip (#193): nothing that works a skipped area.
          const swapProfile = describedSession && state.todayOverride?.skip ? withSkipped(profile, state.todayOverride.skip) : profile;
          const options = (meta ? rankedReplacements(meta, swapProfile, inDay, 6) : []).map((candidate) => ({
            id: candidate.id,
            name: candidate.name,
            meta: `${candidate.equipment} · ${candidate.muscles.slice(0, 2).join(', ')}`,
          }));
          return (
            <SwapSheet
              currentName={exercise.name}
              options={options}
              onPick={(nextId) => swapExercise(sheet.exerciseIndex, nextId)}
              onClose={closeSheet}
            />
          );
        })()}

      {sheet.kind === 'workoutMenu' && current && (
        <WorkoutMenuSheet
          workout={current}
          now={now}
          onSave={() => saveFinish(true)}
          onHide={hideResumeRow}
          onDiscard={requestDiscard}
          onClose={closeSheet}
        />
      )}

      {sheet.kind === 'discardWorkout' && current && (
        <DiscardWorkoutConfirm name={current.name} sets={openDone} onConfirm={discardSession} onCancel={closeSheet} />
      )}

      {sheet.kind === 'ask' && current && (
        <WorkoutAskSheet
          workout={current}
          voice={voiceAvailable && canTalk}
          onLogSet={askLogSet}
          onSwap={pendingExerciseIndex(current) >= 0 && !isLibraryId(current.exercises[pendingExerciseIndex(current)].exerciseId) ? askSwap : undefined}
          onAdd={current.status === 'active' ? askAdd : undefined}
          onBack={() => {
            closeSheet();
            setView('train');
          }}
          onFinish={() => setSheet({ kind: 'workoutMenu' })}
          onVoice={startVoiceAsk}
          onText={(text) => {
            const food = readFoodLog(text);
            askSeqRef.current += 1;
            if (food) setSheet({ kind: 'ask', log: { id: askSeqRef.current, result: food } });
            else askToday('text', text);
          }}
          log={sheet.log && (
            <NutritionLogPill key={sheet.log.id} result={sheet.log.result} actions={nutritionLog} onClose={() => setSheet({ kind: 'ask' })} />
          )}
          onClose={closeSheet}
        />
      )}

      {sheet.kind === 'add' && current && (
        <AddExerciseSheet workoutName={current.name} onAdd={addFromLibrary} onClose={closeSheet} />
      )}

      {sheet.kind === 'typedAsk' && (
        <TypedAskSheet
          onText={(text) => askToday('text', text)}
          onPreview={() => setSheet({ kind: 'preview' })}
          onClose={closeSheet}
        />
      )}

      {startIntent && current && (
        <StartConflictSheet
          openName={current.name}
          sets={openDone}
          nextName={startIntent.kind === 'switch' ? startIntent.option.name : startIntent.nextName}
          onSaveAndStart={saveAndStart}
          onBack={() => setStartIntent(null)}
          onDiscardAndStart={discardAndStart}
        />
      )}
    </PhoneFrame>
  );
}
