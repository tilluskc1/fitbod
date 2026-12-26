import { useEffect, useRef, useState } from 'react';
import { proposalParts, type NutritionLogProposal, type NutritionParseResult } from '../lib/nutritionParse';
import '../screens/nutrition.css';

/** (Nutrition P3) What the pill may do; App owns the stored state. */
export interface NutritionLogActions {
  /** Logs on the local day at the moment of the tap. The new entry's id, or why it was refused. */
  log: (proposal: NutritionLogProposal) => { id: string; note?: string } | { error: string };
  undo: (id: string) => void;
  /** Custom entry, prefilled with what was read. */
  edit: (proposal: NutritionLogProposal) => void;
}

const label = (p: NutritionLogProposal) => (p.servings === 1 ? p.name : `${p.servings} × ${p.name}`);

/**
 * (Nutrition P3) The confirmation for a typed or spoken food log. Nothing is logged until Log is tapped; a
 * second tap in the same moment logs nothing more. After Log, Undo removes that one entry.
 */
export default function NutritionLogPill({ result, actions, onClose }: {
  result: NutritionParseResult;
  actions: NutritionLogActions;
  onClose: () => void;
}) {
  const [logged, setLogged] = useState<string | null>(null);
  const undoRef = useRef<HTMLButtonElement>(null);
  // Log unmounts itself: focus moves to Undo, never to the page body.
  useEffect(() => { if (logged) undoRef.current?.focus(); }, [logged]);
  const [error, setError] = useState<string | null>(null);
  // Set inside the first tap, before React re-renders, so a double tap logs once.
  const busy = useRef(false);
  // A double tap's second tap lands on whatever replaced Log: taps in the first half second after Log are ignored.
  const loggedAt = useRef(0);
  const settled = () => performance.now() - loggedAt.current > 500;

  if (result.kind === 'not-understood') {
    return (
      <div className="nlp">
        <p className="nlp__line" role="status">{result.message}</p>
        <div className="nlp__a nlp__a--one">
          <button type="button" className="secondary" onClick={onClose}>OK</button>
        </div>
      </div>
    );
  }

  const log = () => {
    if (busy.current) return;
    busy.current = true;
    const done = actions.log(result);
    if ('error' in done) {
      busy.current = false;
      setError(done.error);
    } else {
      setError(done.note ?? null);
      loggedAt.current = performance.now();
      setLogged(done.id);
    }
  };
  const undo = () => {
    if (!logged || !settled()) return;
    actions.undo(logged);
    setLogged(null);
    busy.current = false;
  };

  if (logged) {
    return (
      <div className="nlp">
        <p className="nlp__line nlp__line--done">
          <span role="status">Logged <b>{label(result)}</b></span>
          <button type="button" className="nlp__undo" ref={undoRef} onClick={undo}>Undo</button>
        </p>
        {error && <p className="nlp__err" role="alert">{error}</p>}
        <div className="nlp__a nlp__a--one">
          <button type="button" className="secondary" onClick={() => settled() && onClose()}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="nlp">
      <p className="nlp__line" role="status">
        Log <b>{label(result)}</b>
        {/* Each amount stays on one line: "3 g carbs", never "3 g" / "carbs". */}
        {[...proposalParts(result), 'today?'].map((part) => <span key={part}> · <span className="nlp__part">{part}</span></span>)}
      </p>
      {error && <p className="nlp__err" role="alert">{error}</p>}
      <div className="nlp__a">
        <button type="button" className="pill-primary" onClick={log}>Log</button>
        <button type="button" className="secondary" onClick={() => actions.edit(result)}>Edit</button>
        <button type="button" className="secondary" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
