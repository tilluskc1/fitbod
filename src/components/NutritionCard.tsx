import Icon from './ui/Icon';
import type { MacroTargets } from '../lib/nutrition';
import '../screens/nutrition.css';

const n = (value: number) => Math.round(value).toLocaleString('en-US');
/** Capped at 100%: over target shows the real number, never an alarm. */
const share = (value: number, target: number) => (target > 0 ? Math.min(1, value / target) : 0);

function Ring({ part }: { part: number }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  return (
    <svg className="nut-ring" width={44} height={44} viewBox="0 0 44 44" aria-hidden="true" focusable="false">
      <circle cx={22} cy={22} r={r} fill="none" stroke="var(--tick-empty)" strokeWidth={6} />
      {part > 0 && (
        <circle cx={22} cy={22} r={r} fill="none" stroke="var(--tick-done)" strokeWidth={6} strokeLinecap="round"
          strokeDasharray={`${c * part} ${c}`} transform="rotate(-90 22 22)" />
      )}
    </svg>
  );
}

export function Bar({ part }: { part: number }) {
  return <span className="nut-bar" aria-hidden="true"><i style={{ width: `${part * 100}%` }} /></span>;
}

interface CardProps {
  totals: MacroTargets;
  targets: MacroTargets | null;
  error?: string | null;
  onOpen: () => void;
  onLog: () => void;
  onSetUp: () => void;
}

/**
 * (Nutrition P1) Today's compact card, below the workout content: today's protein and calories against the
 * targets, one tap into the Nutrition sheet, and a quiet Log pill (never a second primary button).
 */
export default function NutritionCard({ totals, targets, error, onOpen, onLog, onSetUp }: CardProps) {
  if (!targets) {
    return (
      <section className="t7-card nut-card" aria-label="Nutrition">
        <button type="button" className="nut-card__body" onClick={onSetUp}>
          <Ring part={0} />
          <span className="nut-card__lines">
            <span className="nut-card__t">Nutrition</span>
            <span className="nut-card__note">Add your weight to set targets</span>
          </span>
        </button>
        <button type="button" className="pill-quiet nut-card__log" onClick={onSetUp}>Set up</button>
        {error && <p className="nut-card__err" role="alert">{error}</p>}
      </section>
    );
  }
  const protein = `${n(totals.proteinG)}/${n(targets.proteinG)} g`;
  const kcal = `${n(totals.kcal)}/${n(targets.kcal)} kcal`;
  return (
    <section className="t7-card nut-card" aria-label="Nutrition">
      <button type="button" className="nut-card__body" onClick={onOpen} aria-label={`Nutrition today: protein ${protein}, ${kcal}. Open Nutrition`}>
        <Ring part={share(totals.proteinG, targets.proteinG)} />
        <span className="nut-card__lines">
          <span className="nut-card__t">Nutrition</span>
          <span className="nut-card__row"><span>Protein</span><b>{protein}</b></span>
          <Bar part={share(totals.proteinG, targets.proteinG)} />
          <span className="nut-card__row"><span>Calories</span><b>{kcal}</b></span>
          <Bar part={share(totals.kcal, targets.kcal)} />
        </span>
      </button>
      <button type="button" className="pill-quiet nut-card__log" onClick={onLog}>
        <Icon name="add" size={16} />
        Log
      </button>
      {error && <p className="nut-card__err" role="alert">{error}</p>}
    </section>
  );
}

/** (Nutrition P1) The one-time offer in the card's slot. Not now hides it for good. */
export function NutritionOfferRow({ onSetUp, onDismiss }: { onSetUp: () => void; onDismiss: () => void }) {
  return (
    <section className="t7-card nut-offer" aria-label="Nutrition offer">
      <p>Track protein and calories?</p>
      <span className="nut-offer__a">
        <button type="button" className="body-link nut-offer__yes" onClick={onSetUp}>Set up</button>
        <button type="button" className="body-link" onClick={onDismiss}>Not now</button>
      </span>
    </section>
  );
}

/** (Nutrition P1) Settings › Nutrition: show it on Today (off keeps the data), Targets and Saved meals. */
export function NutritionSettings({ enabled, onToggle, onTargets, onFavorites }: {
  enabled: boolean;
  onToggle: (on: boolean) => void;
  onTargets: () => void;
  onFavorites: () => void;
}) {
  return (
    <section className="settings-group" aria-labelledby="settings-nutrition">
      <h3 className="settings-group__title" id="settings-nutrition">Nutrition</h3>
      <div className="settings-card">
        <div className="settings-row">
          <span className="reminders-rows__l">
            <span id="nutrition-toggle-label">Show Nutrition on Today</span>
            <small>Off keeps what you logged</small>
          </span>
          <div className="unit-toggle" role="group" aria-labelledby="nutrition-toggle-label">
            <button type="button" className={enabled ? 'on' : ''} aria-pressed={enabled} onClick={() => !enabled && onToggle(true)}>On</button>
            <button type="button" className={enabled ? '' : 'on is-neutral'} aria-pressed={!enabled} onClick={() => enabled && onToggle(false)}>Off</button>
          </div>
        </div>
        <button type="button" className="settings-row settings-row--action" onClick={onTargets}>Targets</button>
        <button type="button" className="settings-row settings-row--action" onClick={onFavorites}>Saved meals</button>
      </div>
    </section>
  );
}
