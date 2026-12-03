import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import Sheet from './ui/Sheet';
import type { BodyEntry, Unit } from '../types';
import {
  LENGTH_FIELDS, fmt, lastWeighIn, lengthUnit, numpadKey, parseNumber, readDraft, round1, startDraft, stepWeight,
  todaysEntry, weightBounds, weightMessage, weightStep,
} from '../lib/bodyLog';
import type { BodyDraft } from '../lib/bodyLog';

interface Props {
  log: BodyEntry[] | undefined;
  unit: Unit;
  now: Date;
  /** Skip this week is offered only while the check-in would show. */
  canSkip: boolean;
  onSave: (entry: Omit<BodyEntry, 'id' | 'date'>) => void;
  onSkip: () => void;
  onClose: () => void;
}

type Field = keyof BodyDraft;

const Minus = () => (
  <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19 13H5v-2h14z" /></svg>
);
const Plus = () => (
  <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z" /></svg>
);
const Pencil = () => (
  <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3 17.3V21h3.7L17.8 9.9l-3.7-3.7L3 17.3zM20.7 7a1 1 0 0 0 0-1.4l-2.3-2.3a1 1 0 0 0-1.4 0l-1.8 1.8 3.7 3.7L20.7 7z" /></svg>
);
const Backspace = () => (
  <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M22 3H7l-7 9 7 9h15a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-3 12.6L17.6 17 14 13.4 10.4 17 9 15.6l3.6-3.6L9 8.4 10.4 7 14 10.6 17.6 7 19 8.4 15.4 12z" /></svg>
);

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'];

/**
 * (#520, S13) This week's numbers: a weight stepper (0.2 lb or 0.1 kg) whose number opens a number pad, and
 * optional waist, chest and upper arm in the profile's length unit. Only weight is needed to save; an empty
 * measurement is stored as absent. Out-of-range values get a plain inline message and nothing is saved.
 */
export default function BodyEntrySheet({ log, unit, now, canSkip, onSave, onSkip, onClose }: Props) {
  const [draft, setDraft] = useState<BodyDraft>(() => startDraft(log, now, unit));
  const [error, setError] = useState<{ field: Field; message: string } | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [fresh, setFresh] = useState(true);
  const padRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef<HTMLButtonElement>(null);
  const wasTyping = useRef(false);

  // The number pad takes focus when it opens; Done hands it back to the number.
  useEffect(() => {
    if (typing) padRef.current?.focus();
    else if (wasTyping.current) valueRef.current?.focus();
    wasTyping.current = typing;
  }, [typing]);

  const today = todaysEntry(log, now);
  // "Last week" never means the entry this save replaces.
  const last = lastWeighIn((log ?? []).filter((entry) => entry !== today), now, unit);
  const lu = lengthUnit(unit);
  const step = weightStep(unit);
  const weight = parseNumber(draft.weight);
  const canStep = typeof weight === 'number';
  const { min, max } = weightBounds(unit);

  const set = (field: Field, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    if (error?.field === field) setError(null);
  };

  const stepBy = (direction: 1 | -1) => {
    if (!canStep) return;
    set('weight', fmt(Math.min(max, Math.max(min, stepWeight(weight, unit, direction)))));
  };

  const startTyping = () => {
    setTyped(draft.weight);
    setFresh(true);
    setTyping(true);
  };

  const press = (key: string) => {
    setTyped((text) => numpadKey(text, key, fresh));
    setFresh(false);
    if (error?.field === 'weight') setError(null);
  };

  const done = () => {
    const value = parseNumber(typed);
    if (value === 'invalid' || (typeof value === 'number' && (value < min || value > max))) {
      setError({ field: 'weight', message: weightMessage(unit) });
      return;
    }
    set('weight', value === null ? '' : fmt(value));
    setTyping(false);
  };

  const onPadKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const key = event.key === ',' ? '.' : event.key === 'Backspace' ? 'back' : event.key;
    if (key === 'Enter') {
      event.preventDefault();
      done();
    } else if (KEYS.includes(key)) {
      event.preventDefault();
      press(key);
    }
  };

  const save = () => {
    const result = readDraft(draft, unit);
    if (!result.ok) {
      setError({ field: result.field, message: result.message });
      return;
    }
    onSave(result.entry);
  };

  const typedValue = parseNumber(typed);
  const typedDiff = last && typeof typedValue === 'number' ? round1(typedValue - last.weight) : null;
  const diffText =
    typedDiff === null ? '' : typedDiff === 0 ? ' · same' : ` · ${fmt(Math.abs(typedDiff))} ${unit} ${typedDiff < 0 ? 'lower' : 'higher'}`;
  const weightError = error?.field === 'weight' ? <p className="body-err" role="alert">{error.message}</p> : null;

  return (
    <Sheet title="This week's numbers" subtitle="Only weight is needed. The rest is optional." onClose={onClose} variant="body">
      {typing ? (
        <>
          <div className="body-w body-w--typing">
            <span className="body-eb">Body weight</span>
            <div
              ref={padRef}
              className="body-typed"
              role="textbox"
              tabIndex={0}
              inputMode="decimal"
              aria-label={`Body weight in ${unit}, typing`}
              aria-describedby="body-typed-hint"
              onKeyDown={onPadKey}
            >
              <span className="body-big">{typed}<i className="body-caret" aria-hidden="true" /></span>
              <span className="body-unit">{unit}</span>
            </div>
            <span className="body-sr" id="body-typed-hint">{typed ? `${typed} ${unit}` : 'Empty'}. Use the number pad, then Done.</span>
            {last && <p className="body-last">{last.label} {last.value}{diffText}</p>}
            {weightError}
          </div>
          <div className="body-kp" role="group" aria-label="Number pad">
            {KEYS.map((key) => (
              <button key={key} type="button" onClick={() => press(key)} aria-label={key === 'back' ? 'Delete' : key === '.' ? 'Decimal point' : undefined}>
                {key === 'back' ? <Backspace /> : key}
              </button>
            ))}
          </div>
          <button type="button" className="pill-primary body-save" onClick={done}>Done</button>
        </>
      ) : (
        <>
          <div className="body-w">
            <span className="body-eb">Body weight</span>
            <div className="body-stp">
              <button type="button" className="body-stp__b" aria-label={`Weight down ${step} ${unit}`} onClick={() => stepBy(-1)} disabled={!canStep}>
                <Minus />
              </button>
              <button
                ref={valueRef}
                type="button"
                className="body-stp__v"
                aria-label={draft.weight ? `Type body weight, now ${draft.weight} ${unit}` : `Type body weight in ${unit}`}
                onClick={startTyping}
              >
                <span className="body-big">{draft.weight || '—'}</span>
                <span className="body-unit">{unit} · tap to type <Pencil /></span>
              </button>
              <button type="button" className="body-stp__b" aria-label={`Weight up ${step} ${unit}`} onClick={() => stepBy(1)} disabled={!canStep}>
                <Plus />
              </button>
            </div>
            {last && <p className="body-last">{last.label} {last.value}</p>}
            {weightError}
          </div>

          <h3 className="body-glab">Measurements · optional</h3>
          <div className="body-grp">
            {LENGTH_FIELDS.map((field) => {
              const id = `body-${field.metric}`;
              const bad = error?.field === field.metric;
              return (
                <div className="body-field" key={field.metric}>
                  <label htmlFor={id}>
                    <b>{field.label}</b>
                    <small>{field.hint}</small>
                    <span className="body-sr">, in {lu === 'in' ? 'inches' : 'centimetres'}, optional</span>
                  </label>
                  <span className={`body-inp${bad ? ' body-inp--bad' : ''}`}>
                    <input
                      id={id}
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="—"
                      value={draft[field.metric]}
                      aria-invalid={bad || undefined}
                      aria-describedby={bad ? `${id}-err` : undefined}
                      onChange={(event) => set(field.metric, event.target.value)}
                    />
                    <span className="u" aria-hidden="true">{lu}</span>
                  </span>
                  {bad && <p className="body-err body-field__err" id={`${id}-err`} role="alert">{error.message}</p>}
                </div>
              );
            })}
          </div>

          <button type="button" className="pill-primary body-save" onClick={save}>Save</button>
          {canSkip && (
            <div className="body-ci__skip">
              <button type="button" className="body-link" onClick={onSkip}>Skip this week</button>
            </div>
          )}
          <p className="body-foot">Units follow your profile (Settings › Units).</p>
        </>
      )}
    </Sheet>
  );
}
