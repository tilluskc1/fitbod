import { useEffect, useRef, useState, type ReactNode } from 'react';
import Sheet from '../components/ui/Sheet';
import Icon from '../components/ui/Icon';
import { Bar } from '../components/NutritionCard';
import type { BodyEntry, Profile, Unit } from '../types';
import { parseNumber, weightBounds, weightIn, weightMessage } from '../lib/bodyLog';
import {
  EDIT_DAYS,
  EMPTY_DRAFT,
  LIMITS,
  PRESETS,
  addDays,
  clampServings,
  copyPreviousDay,
  dayTotals,
  deleteEntry,
  deleteFavorite,
  draftOf,
  entriesOn,
  entryMacros,
  logEntry,
  logFavorite,
  logPreset,
  macroLine,
  newId,
  readMacros,
  recipePerServing,
  removeEntries,
  restoreEntry,
  restoreFavorite,
  saveFavorite,
  sortedFavorites,
  updateEntry,
  type MacroDraft,
  type MacroKey,
  type MacroSet,
  type NutritionGoal,
  type NutritionState,
  type Removed,
  type RemovedFavorite,
} from '../lib/nutrition';
import { GOAL_LABEL, basisLine, macrosDisagree, readTargets, resolveTargets, targetDraft, type TargetDraft } from '../lib/nutritionTargets';
import './nutrition.css';

export type NutritionView = 'day' | 'quick' | 'targets' | 'favorites';

interface Props {
  nutrition: NutritionState;
  today: string;
  profile: Profile;
  bodyLog: BodyEntry[] | undefined;
  unit: Unit;
  initial?: NutritionView;
  /** (Nutrition P3) Ask's Edit: opens on Custom entry with this name and these macros filled in. */
  prefill?: { name: string; macros: MacroSet };
  error: string | null;
  /** Applied to the freshest stored copy and saved; runs synchronously. */
  onChange: (change: (state: NutritionState) => NutritionState) => void;
  onSaveWeight: (weightKg: number) => void;
  onClose: () => void;
}

type Screen =
  | { kind: 'day' }
  | { kind: 'add' }
  | { kind: 'edit'; id: string }
  | { kind: 'favorites' }
  | { kind: 'favorite'; id?: string }
  | { kind: 'targets' };

type Undo = { message: string; ids?: string[]; removed?: Removed; favorite?: RemovedFavorite } | null;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const n = (value: number) => Math.round(value).toLocaleString('en-US');

/** "Fri Dec 25", in a fixed English form. */
function dayLabel(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const at = new Date(y, m - 1, d, 12);
  return `${DAYS[at.getDay()]} ${MONTHS[at.getMonth()]} ${d}`;
}

function timeLabel(iso: string): string {
  const at = new Date(iso);
  const h = at.getHours();
  return `${h % 12 || 12}:${String(at.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const FIELDS: { key: MacroKey; label: string; unit: string }[] = [
  { key: 'proteinG', label: 'Protein', unit: 'g' },
  { key: 'kcal', label: 'Calories', unit: 'kcal' },
  { key: 'carbsG', label: 'Carbs', unit: 'g' },
  { key: 'fatG', label: 'Fat', unit: 'g' },
];

function Field({ id, label, unit, value, onChange, bad, error, placeholder, disabled }: {
  id: string;
  label: string;
  unit?: string;
  value: string;
  onChange: (value: string) => void;
  bad?: boolean;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <div className="nut-field">
      <label htmlFor={id}>{label}</label>
      <span className={`body-inp${bad ? ' body-inp--bad' : ''}`}>
        <input
          id={id}
          inputMode={unit ? 'decimal' : 'text'}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? `${id}-err` : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        {unit && <span className="u" aria-hidden="true">{unit}</span>}
      </span>
      {bad && error && <p className="body-err" id={`${id}-err`} role="alert">{error}</p>}
    </div>
  );
}

function MacroFields({ prefix, draft, onChange, error, disabled }: {
  prefix: string;
  draft: MacroDraft;
  onChange: (draft: MacroDraft) => void;
  error?: { field: MacroKey; message: string } | null;
  disabled?: boolean;
}) {
  return (
    <div className="nut-grid">
      {FIELDS.map((field) => (
        <Field
          key={field.key}
          id={`${prefix}-${field.key}`}
          label={field.label}
          unit={field.unit}
          value={draft[field.key]}
          placeholder="—"
          disabled={disabled}
          bad={error?.field === field.key}
          error={error?.message}
          onChange={(value) => onChange({ ...draft, [field.key]: value })}
        />
      ))}
    </div>
  );
}

/**
 * (Nutrition P1) One sheet for the whole add-on: the day's totals and log, quick add, saved meals (one tap
 * logs a serving), custom entry, edit and delete with undo, copy yesterday, saved-meal and recipe editing,
 * and targets. Numbers are only what the lifter typed or the estimate says it is.
 */
export default function NutritionSheet({ nutrition, today, profile, bodyLog, unit, initial = 'day', prefill, error, onChange, onSaveWeight, onClose }: Props) {
  const [screen, setScreen] = useState<Screen>(() => (prefill ? { kind: 'add' } : { kind: initial === 'quick' ? 'day' : initial }));
  const [day, setDay] = useState(today);
  // Across local midnight the sheet follows today if it was showing today, so a log at 00:00:10 lands on the new day.
  const [shownToday, setShownToday] = useState(today);
  if (shownToday !== today) {
    setShownToday(today);
    if (day === shownToday) setDay(today);
  }
  const [undo, setUndo] = useState<Undo>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmCopy, setConfirmCopy] = useState(false);
  const quickRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (initial === 'quick') quickRef.current?.scrollIntoView({ block: 'start' });
  }, [initial]);

  const resolved = resolveTargets(nutrition, profile, bodyLog);
  const targets = resolved?.targets ?? null;
  const entries = entriesOn(nutrition, day);
  const totals = dayTotals(entries);
  const oldest = addDays(today, -(EDIT_DAYS - 1));
  const isToday = day === today;

  /**
   * Apply a change; the ids it added (or the entry it removed) back the Undo. A `note` is shown after the
   * message and keeps the Undo. False when the change was refused.
   */
  const apply = (fn: (state: NutritionState) => { state: NutritionState; error?: string; note?: string; removed?: Removed | null }, message: string): boolean => {
    let added: string[] = [];
    let removed: Removed | null = null;
    let refused: string | undefined;
    let note: string | undefined;
    onChange((state) => {
      const result = fn(state);
      refused = result.error;
      note = result.note;
      removed = result.removed ?? null;
      const before = new Set(state.entries.map((entry) => entry.id));
      added = result.state.entries.filter((entry) => !before.has(entry.id)).map((entry) => entry.id);
      return result.state;
    });
    if (refused) {
      setProblem(refused);
      setUndo(null);
      return false;
    }
    setProblem(null);
    const shown = note ? `${message} ${note}` : message;
    setUndo(removed ? { message: shown, removed } : added.length ? { message: shown, ids: added } : { message: shown });
    return true;
  };

  const removeFavorite = (id: string, name: string) => {
    let removed: RemovedFavorite | null = null;
    onChange((state) => {
      const result = deleteFavorite(state, id);
      removed = result.removed;
      return result.state;
    });
    setProblem(null);
    setUndo({ message: `Removed ${name}. Logged entries stay.`, favorite: removed ?? undefined });
    setScreen({ kind: 'favorites' });
  };

  const runUndo = () => {
    if (!undo) return;
    const { ids, removed, favorite } = undo;
    if (removed) onChange((state) => restoreEntry(state, removed));
    else if (favorite) onChange((state) => restoreFavorite(state, favorite));
    else if (ids) onChange((state) => removeEntries(state, ids));
    setUndo(null);
  };

  const back = () => {
    setScreen({ kind: 'day' });
    setProblem(null);
  };

  const title = screen.kind === 'add' ? 'Custom entry'
    : screen.kind === 'edit' ? 'Edit entry'
    : screen.kind === 'favorites' ? 'Saved meals'
    : screen.kind === 'favorite' ? (screen.id ? 'Edit saved meal' : 'New saved meal')
    : screen.kind === 'targets' ? 'Targets'
    : 'Nutrition';

  const status = (undo || problem || error) && (
    <div className={`nut-status${problem || error ? ' nut-status--bad' : ''}`} role="status">
      <span>{problem ?? error ?? undo?.message}</span>
      {undo && !problem && (undo.ids || undo.removed || undo.favorite) && (
        <button type="button" className="nut-status__undo" onClick={runUndo}>Undo</button>
      )}
    </div>
  );

  const backRow = (
    <button type="button" className="text-action nut-back" onClick={back}>
      <Icon name="arrow_back_ios_new" size={14} />
      Back to {isToday ? 'today' : dayLabel(day)}
    </button>
  );

  let body;
  if (screen.kind === 'add') {
    body = <AddForm day={day} backRow={backRow} prefill={prefill} onDone={(message, fn) => { apply(fn, message); back(); }} />;
  } else if (screen.kind === 'edit') {
    const entry = nutrition.entries.find((item) => item.id === screen.id);
    body = entry ? (
      <EditForm
        entry={entry}
        days={Array.from({ length: EDIT_DAYS }, (_, index) => addDays(today, -index))}
        backRow={backRow}
        onSave={(patch) => { onChange((state) => updateEntry(state, entry.id, patch)); setUndo({ message: `Saved ${patch.name.trim() || entry.name}.` }); back(); }}
        onDelete={() => { apply((state) => deleteEntry(state, entry.id), `Deleted ${entry.name}.`); back(); }}
      />
    ) : <>{backRow}<p className="nut-empty">That entry is gone.</p></>;
  } else if (screen.kind === 'favorites') {
    const list = sortedFavorites(nutrition.favorites);
    const full = list.length >= LIMITS.favorites;
    body = (
      <>
        {backRow}
        {status}
        {list.length === 0 && <p className="nut-empty">No saved meals yet. Save one here, or tick "Save as a saved meal" on a custom entry.</p>}
        <ul className="nut-list">
          {list.map((favorite) => (
            <li key={favorite.id}>
              <button type="button" className="nut-row" onClick={() => { setScreen({ kind: 'favorite', id: favorite.id }); setUndo(null); setProblem(null); }}>
                <span className="nut-row__t">{favorite.name}<small> · {favorite.servingLabel}{favorite.items ? ' · recipe' : ''}</small></span>
                <span className="nut-row__m">{macroLine(favorite.perServing)}</span>
                <Icon name="edit" size={18} className="nut-row__i" />
              </button>
            </li>
          ))}
        </ul>
        {full && <p className="nut-hint" id="nut-favs-full">You have {LIMITS.favorites} saved meals, the most there can be. Delete one to save another.</p>}
        <div className="sheet-actions">
          <button type="button" className="secondary" disabled={full} aria-describedby={full ? 'nut-favs-full' : undefined} onClick={() => { setScreen({ kind: 'favorite' }); setUndo(null); setProblem(null); }}>
            <Icon name="add" size={18} />
            New saved meal
          </button>
        </div>
      </>
    );
  } else if (screen.kind === 'favorite') {
    const favorite = screen.id ? nutrition.favorites.find((item) => item.id === screen.id) : undefined;
    body = (
      <FavoriteForm
        key={screen.id ?? 'new'}
        favorite={favorite}
        status={status}
        onBack={() => { setScreen({ kind: 'favorites' }); setProblem(null); }}
        onSave={(input) => {
          // Refused (the list filled up meanwhile): stay, so the typed meal is not lost and the reason shows here.
          if (apply((state) => saveFavorite(state, input, new Date()), `Saved ${input.name.trim() || 'saved meal'}.`)) setScreen({ kind: 'favorites' });
        }}
        onDelete={favorite ? () => removeFavorite(favorite.id, favorite.name) : undefined}
      />
    );
  } else if (screen.kind === 'targets') {
    body = (
      <TargetsForm
        // A new weigh-in or goal moves the shown targets: remount so the fields follow them.
        key={JSON.stringify(resolved?.targets ?? null)}
        nutrition={nutrition}
        profile={profile}
        bodyLog={bodyLog}
        unit={unit}
        backRow={backRow}
        onGoal={(goal) => onChange((state) => {
          const next = { ...state };
          if (goal) next.goal = goal; else delete next.goal;
          return next;
        })}
        onOverride={(override) => {
          onChange((state) => {
            const next = { ...state };
            if (override) next.targetOverride = override; else delete next.targetOverride;
            return next;
          });
          setUndo({ message: override ? 'Targets saved.' : 'Back to the estimate.' });
          back();
        }}
        onSaveWeight={onSaveWeight}
      />
    );
  } else {
    const favorites = sortedFavorites(nutrition.favorites);
    const previous = entriesOn(nutrition, addDays(day, -1));
    const copy = () => {
      setConfirmCopy(false);
      apply((state) => {
        const copied = copyPreviousDay(state, day, new Date());
        return copied.ids.length ? { state: copied.state } : { state, error: 'Nothing to copy, or this day is full.' };
      }, `Copied ${previous.length} item${previous.length === 1 ? '' : 's'} from ${isToday ? 'yesterday' : dayLabel(addDays(day, -1))}.`);
    };
    body = (
      <>
        <div className="nut-day" role="group" aria-label="Day">
          <button type="button" className="nut-day__b" aria-label="Previous day" disabled={day <= oldest} onClick={() => { setDay(addDays(day, -1)); setUndo(null); setConfirmCopy(false); }}>
            <Icon name="arrow_back_ios_new" size={16} />
          </button>
          <span className="nut-day__l" aria-live="polite">{isToday ? `Today · ${dayLabel(day)}` : dayLabel(day)}</span>
          <button type="button" className="nut-day__b" aria-label="Next day" disabled={day >= today} onClick={() => { setDay(addDays(day, 1)); setUndo(null); setConfirmCopy(false); }}>
            <Icon name="chevron_right" size={20} />
          </button>
        </div>

        <section className="nut-totals" aria-label="Totals">
          <div className="nut-total">
            <span>Protein</span>
            <b>{n(totals.proteinG)}{targets && <small> / {n(targets.proteinG)} g</small>}{!targets && <small> g</small>}</b>
            {targets && <Bar part={Math.min(1, totals.proteinG / Math.max(1, targets.proteinG))} />}
          </div>
          <div className="nut-total">
            <span>Calories</span>
            <b>{n(totals.kcal)}{targets && <small> / {n(targets.kcal)}</small>}<small> kcal</small></b>
            {targets && <Bar part={Math.min(1, totals.kcal / Math.max(1, targets.kcal))} />}
          </div>
          <p className="nut-totals__more">
            Carbs {n(totals.carbsG)}{targets ? ` / ${n(targets.carbsG)}` : ''} g · Fat {n(totals.fatG)}{targets ? ` / ${n(targets.fatG)}` : ''} g
          </p>
          {!targets && (
            <button type="button" className="body-link nut-link" onClick={() => setScreen({ kind: 'targets' })}>Add your weight to set targets</button>
          )}
        </section>

        {status}

        <section className="nut-sec" ref={quickRef} aria-labelledby="nut-quick">
          <h3 className="nut-h" id="nut-quick">Quick add</h3>
          <div className="nut-pills">
            {PRESETS.map((preset) => (
              <button key={preset.id} type="button" className="nut-pill" onClick={() => apply((state) => logPreset(state, preset, new Date(), day), `Logged ${preset.name}.`)}>
                {preset.label}
              </button>
            ))}
            <button type="button" className="nut-pill" onClick={() => { setScreen({ kind: 'add' }); setUndo(null); }}>
              <Icon name="add" size={16} />
              Custom
            </button>
          </div>
        </section>

        <section className="nut-sec" aria-labelledby="nut-favs">
          <div className="nut-sec__h">
            <h3 className="nut-h" id="nut-favs">Saved meals</h3>
            <button type="button" className="body-link" onClick={() => setScreen({ kind: 'favorites' })}>{favorites.length ? 'Edit' : 'Add'}</button>
          </div>
          {favorites.length === 0 ? (
            <p className="nut-hint">Save a meal once, then log it with one tap.</p>
          ) : (
            <ul className="nut-favs">
              {favorites.map((favorite) => (
                <li key={favorite.id}>
                  <button type="button" className="nut-fav" onClick={() => apply((state) => logFavorite(state, favorite.id, new Date(), day), `Logged ${favorite.name}.`)}>
                    <b>{favorite.name}</b>
                    <small>{favorite.perServing.proteinG === undefined ? '—' : `${n(favorite.perServing.proteinG)} g P`} · {favorite.perServing.kcal === undefined ? '—' : `${n(favorite.perServing.kcal)} kcal`}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="nut-sec" aria-labelledby="nut-log">
          <h3 className="nut-h" id="nut-log">{isToday ? "Today's log" : `Log · ${dayLabel(day)}`}</h3>
          {entries.length === 0 ? (
            <p className="nut-empty">Nothing logged{isToday ? ' yet today' : ' this day'}. Tap a quick add or a saved meal.</p>
          ) : (
            <ul className="nut-list">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <button type="button" className="nut-row" onClick={() => { setScreen({ kind: 'edit', id: entry.id }); setUndo(null); }}>
                    <span className="nut-row__t">
                      {entry.name}
                      <small> · {entry.servings === 1 ? entry.servingLabel ?? '1 serving' : `${entry.servings} × ${entry.servingLabel ?? 'serving'}`}</small>
                    </span>
                    <span className="nut-row__m">{macroLine(entryMacros(entry))}{entry.kcalFromMacros ? ' (kcal from macros)' : ''}</span>
                    <span className="nut-row__time">{timeLabel(entry.at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="sheet-actions">
          {confirmCopy ? (
            <div className="nut-confirm" role="group" aria-label="Copy confirmation">
              <p>Add {previous.length} item{previous.length === 1 ? '' : 's'} from {isToday ? 'yesterday' : dayLabel(addDays(day, -1))} to this day too?</p>
              <div className="nut-confirm__a">
                <button type="button" className="secondary" onClick={() => setConfirmCopy(false)}>Cancel</button>
                <button type="button" className="secondary" onClick={copy}>Copy</button>
              </div>
            </div>
          ) : (
            <button type="button" className="secondary" disabled={previous.length === 0} onClick={() => (entries.length ? setConfirmCopy(true) : copy())}>
              {isToday ? 'Copy yesterday' : 'Copy the day before'}
              {previous.length === 0 && <small className="nut-muted"> · nothing logged</small>}
            </button>
          )}
          <button type="button" className="secondary" onClick={() => setScreen({ kind: 'targets' })}>Targets</button>
        </div>
      </>
    );
  }

  return (
    <Sheet title={title} onClose={onClose} variant="body" headingId="nutrition-title">
      <div className="nut">{body}</div>
    </Sheet>
  );
}

type Applied = (state: NutritionState) => { state: NutritionState; error?: string; note?: string };

function AddForm({ day, backRow, prefill, onDone }: {
  day: string;
  backRow: ReactNode;
  prefill?: { name: string; macros: MacroSet };
  onDone: (message: string, fn: Applied) => void;
}) {
  const [name, setName] = useState(prefill?.name ?? '');
  const [draft, setDraft] = useState<MacroDraft>(() => (prefill ? draftOf(prefill.macros) : EMPTY_DRAFT));
  const [save, setSave] = useState(false);
  const [error, setError] = useState<{ field: MacroKey; message: string } | null>(null);
  const submit = () => {
    const read = readMacros(draft);
    if (!read.ok) {
      setError({ field: read.field, message: read.message });
      document.getElementById(`add-${read.field}`)?.focus();
      return;
    }
    const label = name.trim() || 'Quick add';
    onDone(`Logged ${label}.`, (state) => {
      const now = new Date();
      const logged = logEntry(state, { ...read.macros, name: label, source: 'custom', kcalFromMacros: read.kcalFromMacros }, now, day);
      if (!logged.ok) return { state, error: logged.error };
      if (!save) return { state: logged.state };
      const saved = saveFavorite(logged.state, { name: label, servingLabel: '1 serving', perServing: read.macros }, now);
      return saved.ok ? { state: saved.state } : { state: logged.state, note: `Not added to saved meals: you already have ${LIMITS.favorites}.` };
    });
  };
  return (
    <>
      {backRow}
      <Field id="add-name" label="Name (optional)" value={name} onChange={setName} placeholder="Quick add" />
      <MacroFields prefix="add" draft={draft} onChange={(next) => { setDraft(next); setError(null); }} error={error} />
      <p className="nut-hint">Protein alone is fine. Leave calories blank to work them out from protein, carbs and fat.</p>
      <label className="nut-check">
        <input type="checkbox" checked={save} onChange={(event) => setSave(event.target.checked)} />
        Save as a saved meal
      </label>
      <div className="sheet-actions">
        <button type="button" className="primary" onClick={submit}>Log it</button>
      </div>
    </>
  );
}

function EditForm({ entry, days, backRow, onSave, onDelete }: {
  entry: NutritionState['entries'][number];
  days: string[];
  backRow: ReactNode;
  onSave: (patch: Parameters<typeof updateEntry>[2]) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(entry.name);
  const [servings, setServings] = useState(entry.servings);
  // Calories worked out from the macros stay blank, so editing a macro works them out again.
  const [draft, setDraft] = useState<MacroDraft>(() => (entry.kcalFromMacros ? { ...draftOf(entry), kcal: '' } : draftOf(entry)));
  const [day, setDay] = useState(entry.day);
  const [error, setError] = useState<{ field: MacroKey; message: string } | null>(null);
  const choices = days.includes(entry.day) ? days : [entry.day, ...days];
  const submit = () => {
    const read = readMacros(draft);
    if (!read.ok) {
      setError({ field: read.field, message: read.message });
      return;
    }
    onSave({ name, servings, day, ...read.macros, kcalFromMacros: read.kcalFromMacros });
  };
  return (
    <>
      {backRow}
      <Field id="edit-name" label="Name" value={name} onChange={setName} />
      <div className="nut-serv" role="group" aria-labelledby="edit-serv-l">
        <span id="edit-serv-l">Servings</span>
        <button type="button" className="nut-day__b" aria-label="Half a serving less" disabled={servings <= 0.5} onClick={() => setServings(clampServings(servings - 0.5))}>
          <Icon name="remove" size={18} />
        </button>
        <output aria-live="polite">{servings}</output>
        <button type="button" className="nut-day__b" aria-label="Half a serving more" disabled={servings >= 20} onClick={() => setServings(clampServings(servings + 0.5))}>
          <Icon name="add" size={18} />
        </button>
      </div>
      <p className="nut-hint">Per serving{entry.servingLabel ? ` (${entry.servingLabel})` : ''}:</p>
      <MacroFields prefix="edit" draft={draft} onChange={(next) => { setDraft(next); setError(null); }} error={error} />
      <div className="nut-field">
        <label htmlFor="edit-day">Day</label>
        <select id="edit-day" className="nut-select" value={day} onChange={(event) => setDay(event.target.value)}>
          {choices.map((option, index) => <option key={option} value={option}>{index === 0 && option === days[0] ? `Today · ${dayLabel(option)}` : dayLabel(option)}</option>)}
        </select>
      </div>
      <div className="sheet-actions">
        <button type="button" className="primary" onClick={submit}>Save</button>
        <button type="button" className="body-link nut-danger" onClick={onDelete}>Delete entry</button>
      </div>
    </>
  );
}

interface ItemDraft { id: string; name: string; draft: MacroDraft }

function FavoriteForm({ favorite, status, onBack, onSave, onDelete }: {
  favorite?: NutritionState['favorites'][number];
  status: ReactNode;
  onBack: () => void;
  onSave: (input: Parameters<typeof saveFavorite>[1]) => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(favorite?.name ?? '');
  const [serving, setServing] = useState(favorite?.servingLabel ?? '1 serving');
  const [draft, setDraft] = useState<MacroDraft>(() => (favorite && !favorite.items ? draftOf(favorite.perServing) : EMPTY_DRAFT));
  const [items, setItems] = useState<ItemDraft[]>(() => (favorite?.items ?? []).map((item) => ({ id: item.id, name: item.name, draft: draftOf(item) })));
  const [makes, setMakes] = useState(String(favorite?.recipeServings ?? 1));
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<{ field: MacroKey; message: string } | null>(null);
  const recipe = items.length > 0;

  const readItems = () => {
    const out = [];
    for (const [index, item] of items.entries()) {
      const read = readMacros(item.draft);
      if (!read.ok) return { error: `Ingredient ${index + 1}: ${read.message}` };
      out.push({ id: item.id, name: item.name.trim() || `Ingredient ${index + 1}`, ...read.macros });
    }
    return { items: out };
  };
  const servings = parseNumber(makes);
  const servingsOk = typeof servings === 'number' && servings >= 1 && servings <= 100;
  const preview = recipe ? readItems() : null;
  const perServing = preview?.items && servingsOk ? recipePerServing(preview.items, servings) : null;

  const submit = () => {
    if (!name.trim()) {
      setError('Give the meal a name.');
      document.getElementById('fav-name')?.focus();
      return;
    }
    if (recipe) {
      const read = readItems();
      if (!read.items) return setError(read.error);
      if (!servingsOk) return setError('Servings the recipe makes: 1 to 100.');
      onSave({ id: favorite?.id, name, servingLabel: serving, perServing: recipePerServing(read.items, servings), items: read.items, recipeServings: servings });
      return;
    }
    const read = readMacros(draft);
    if (!read.ok) {
      setFieldError({ field: read.field, message: read.message });
      return;
    }
    onSave({ id: favorite?.id, name, servingLabel: serving, perServing: read.macros });
  };

  return (
    <>
      <button type="button" className="text-action nut-back" onClick={onBack}>
        <Icon name="arrow_back_ios_new" size={14} />
        Back to saved meals
      </button>
      {status}
      <Field id="fav-name" label="Name" value={name} onChange={(value) => { setName(value); setError(null); }} placeholder="Chicken bowl" bad={error === 'Give the meal a name.'} error={error ?? undefined} />
      <Field id="fav-serving" label="One serving is" value={serving} onChange={setServing} placeholder="1 bowl" />
      {recipe ? (
        <>
          <h3 className="nut-h">Ingredients</h3>
          {items.map((item, index) => (
            <div className="nut-item" key={item.id}>
              <div className="nut-item__h">
                <Field id={`item-${item.id}-name`} label={`Ingredient ${index + 1}`} value={item.name} placeholder="Rice" onChange={(value) => setItems(items.map((it) => (it.id === item.id ? { ...it, name: value } : it)))} />
                <button type="button" className="nut-day__b" aria-label={`Remove ingredient ${index + 1}`} onClick={() => setItems(items.filter((it) => it.id !== item.id))}>
                  <Icon name="close" size={18} />
                </button>
              </div>
              <MacroFields prefix={`item-${item.id}`} draft={item.draft} onChange={(next) => { setItems(items.map((it) => (it.id === item.id ? { ...it, draft: next } : it))); setError(null); }} />
            </div>
          ))}
          <Field id="fav-makes" label="The recipe makes (servings)" unit="×" value={makes} onChange={setMakes} bad={!servingsOk} error="Servings the recipe makes: 1 to 100." />
          <p className="nut-hint" aria-live="polite">Per serving: {perServing ? macroLine(perServing) : 'fill in the ingredients'}</p>
        </>
      ) : (
        <>
          <p className="nut-hint">Per serving:</p>
          <MacroFields prefix="fav" draft={draft} onChange={(next) => { setDraft(next); setFieldError(null); }} error={fieldError} />
        </>
      )}
      <button type="button" className="text-action" onClick={() => setItems([...items, { id: newId(), name: '', draft: EMPTY_DRAFT }])}>
        <Icon name="add" size={16} />
        {recipe ? 'Add another ingredient' : 'Build it from ingredients'}
      </button>
      {error && error !== 'Give the meal a name.' && <p className="body-err" role="alert">{error}</p>}
      <div className="sheet-actions">
        <button type="button" className="primary" onClick={submit}>Save meal</button>
        {onDelete && <button type="button" className="body-link nut-danger" onClick={onDelete}>Delete saved meal</button>}
      </div>
    </>
  );
}

function TargetsForm({ nutrition, profile, bodyLog, unit, backRow, onGoal, onOverride, onSaveWeight }: {
  nutrition: NutritionState;
  profile: Profile;
  bodyLog: BodyEntry[] | undefined;
  unit: Unit;
  backRow: ReactNode;
  onGoal: (goal: NutritionGoal | undefined) => void;
  onOverride: (override: NutritionState['targetOverride']) => void;
  onSaveWeight: (weightKg: number) => void;
}) {
  const resolved = resolveTargets(nutrition, profile, bodyLog);
  const estimated = resolveTargets({ goal: nutrition.goal }, profile, bodyLog);
  const estimate = estimated?.source === 'estimate' ? estimated : null;
  const [draft, setDraft] = useState<TargetDraft>(() => targetDraft(resolved?.targets ?? null));
  const [weight, setWeight] = useState('');
  const [weightError, setWeightError] = useState<string | null>(null);
  const [error, setError] = useState<{ field: keyof TargetDraft; message: string } | null>(null);
  const goal = estimate?.basis.goal ?? nutrition.goal;
  const read = readTargets(draft);

  const saveWeight = () => {
    const value = parseNumber(weight);
    const { min, max } = weightBounds(unit);
    if (typeof value !== 'number' || value < min || value > max) {
      setWeightError(weightMessage(unit));
      return;
    }
    setWeightError(null);
    onSaveWeight(weightIn(value, unit));
  };

  const save = () => {
    if (!read.ok) {
      setError({ field: read.field, message: read.message });
      return;
    }
    // Saving the estimate unchanged must not pin it: later weigh-ins keep moving it.
    if (!nutrition.targetOverride && estimate && JSON.stringify(read.targets) === JSON.stringify(estimate.targets)) {
      onOverride(undefined);
      return;
    }
    onOverride(read.targets);
  };

  return (
    <>
      {backRow}
      {!estimate && (
        <div className="nut-sec">
          <p className="nut-hint">Add your weight for a starting estimate. It also counts as this week's weigh-in.</p>
          <Field id="nut-weight" label="Your weight" unit={unit} value={weight} onChange={(value) => { setWeight(value); setWeightError(null); }} bad={Boolean(weightError)} error={weightError ?? undefined} />
          <button type="button" className="secondary" onClick={saveWeight}>Save weight</button>
        </div>
      )}
      <div className="nut-sec">
        <h3 className="nut-h" id="nut-goal">Goal</h3>
        <div className="body-seg" role="group" aria-labelledby="nut-goal">
          {(['cut', 'maintain', 'leanBulk'] as const).map((option) => (
            <button key={option} type="button" className={goal === option ? 'on' : ''} aria-pressed={goal === option} onClick={() => onGoal(option)}>
              {GOAL_LABEL[option]}
            </button>
          ))}
        </div>
        {nutrition.goal ? (
          <button type="button" className="body-link nut-link" onClick={() => onGoal(undefined)}>Follow my training goal instead</button>
        ) : (
          <p className="nut-hint">From your training goal. Pick one to keep it.</p>
        )}
      </div>
      {estimate && <p className="nut-basis">{basisLine(estimate.basis, unit)}</p>}
      <p className="nut-hint">{resolved?.source === 'override' ? 'Your own targets. They win over the goal; reset to use the estimate.' : 'Starting estimate. Change it any time.'}</p>
      <div className="nut-grid">
        {(['kcal', 'proteinG', 'carbsG', 'fatG'] as const).map((key) => (
          <Field
            key={key}
            id={`target-${key}`}
            label={key === 'kcal' ? 'Calories' : key === 'proteinG' ? 'Protein' : key === 'carbsG' ? 'Carbs' : 'Fat'}
            unit={key === 'kcal' ? 'kcal' : 'g'}
            value={draft[key]}
            bad={error?.field === key}
            error={error?.message}
            onChange={(value) => { setDraft({ ...draft, [key]: value }); setError(null); }}
          />
        ))}
      </div>
      {read.ok && macrosDisagree(read.targets) && (
        <p className="nut-hint nut-warn">Protein, carbs and fat add up to {n(read.targets.proteinG * 4 + read.targets.carbsG * 4 + read.targets.fatG * 9)} kcal, more than 10% off your calorie target.</p>
      )}
      <div className="sheet-actions">
        <button type="button" className="primary" onClick={save}>Save targets</button>
        {nutrition.targetOverride && estimate && (
          <button type="button" className="secondary" onClick={() => onOverride(undefined)}>Reset to estimate</button>
        )}
      </div>
    </>
  );
}
