import type { WeekCardModel } from '../lib/weeklyStreak';

/** (#518) Inline glyphs: the subset icon font carries neither, and both must render offline. */
function Check({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" />
    </svg>
  );
}

function Flame() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M13.5.7s.7 2.7.7 4.9c0 2.1-1.4 3.8-3.5 3.8S7.4 7.9 7.4 6l.1-.4C5.5 7.8 4.4 10.7 4.4 13.4 4.4 18.1 8.2 22 13 22s8.6-3.9 8.6-8.6C21.6 8.1 18.4 3.7 13.5.7z" />
    </svg>
  );
}

const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * (#518, S11) The This week commitment card and, under it, Recent weeks (or How it works in the
 * first week). Read-only: nothing here is a control, and every figure comes from `weekCard`.
 */
export default function WeeklyStreakCards({ model }: { model: WeekCardModel }) {
  const fill = Math.max(0, Math.min(1, model.ring)) * CIRCUMFERENCE;
  return (
    <>
      <section className="wk-card" aria-label="This week" data-state={model.state}>
        <div className="wk-card__h">
          <h2 className="wk-card__eb">{model.eyebrow}</h2>
          {model.chip && (
            <span className={`wk-card__chip${model.chip.tone === 'soft' ? ' wk-card__chip--soft' : ''}`}>
              {model.chip.tone === 'streak' && <Flame />}
              {model.chip.text}
            </span>
          )}
        </div>
        <div className="wk-card__mid">
          <div className="wk-ring" role="img" aria-label={model.ringLabel}>
            <svg viewBox="0 0 92 92" aria-hidden="true" focusable="false">
              <circle className="wk-ring__track" cx="46" cy="46" r={RADIUS} fill="none" strokeWidth="9" />
              {/* No cap dot at 0: the fill is not drawn at all. */}
              {fill > 0 && (
                <circle
                  className="wk-ring__fill"
                  cx="46"
                  cy="46"
                  r={RADIUS}
                  fill="none"
                  strokeWidth="9"
                  strokeLinecap="butt"
                  strokeDasharray={`${fill.toFixed(1)} ${CIRCUMFERENCE.toFixed(1)}`}
                />
              )}
            </svg>
            <div className="wk-ring__c" aria-hidden="true">
              <b>{model.ringCount}/{model.planned}</b>
              <small>kept</small>
            </div>
          </div>
          <div className="wk-card__tx">
            <b>{model.headline}</b>
            <span>
              {model.body}
              {model.bodyTail && <> <span className="wk-nowrap">{model.bodyTail}</span></>}
            </span>
          </div>
        </div>
        <div className="wk-days" role="img" aria-label={model.daysLabel}>
          {model.days.map((day) => (
            <div key={day.index} className={`wk-day wk-day--${day.marker}${day.today ? ' wk-day--today' : ''}`}>
              <i>{day.marker === 'done' && <Check size={16} />}</i>
              <span>{day.letter}</span>
            </div>
          ))}
        </div>
        {model.list && (
          <p className="wk-card__plans"><b>{model.listLabel}</b> {model.list}</p>
        )}
        {model.legend && <p className="wk-card__rule">Dashed circle = a planned day you missed.</p>}
      </section>

      {model.recent ? (
        <section className="wk-hist" aria-label="Recent weeks">
          <div className="wk-hist__h">
            <h2>Recent weeks</h2>
            <span>{model.recent.summary}</span>
          </div>
          <div className="wk-hist__weeks" role="img" aria-label={model.recent.label}>
            {model.recent.weeks.map((week, index) => (
              <div
                key={week.label}
                className={week.now ? 'wk-hist__now' : undefined}
                // Fewer than six weeks: the strip keeps its spacing and "Now" stays in the last column.
                style={index === 0 ? { gridColumnStart: 7 - model.recent!.weeks.length } : undefined}
              >
                <i className={week.kept ? 'is-kept' : week.now ? 'is-now' : undefined}>{week.kept && <Check size={14} />}</i>
                <span>{week.label}</span>
              </div>
            ))}
          </div>
          <p className="wk-hist__key" aria-hidden="true">
            <i className="is-kept"><Check size={10} /></i>week kept
            <span className="wk-hist__dot">·</span>
            <i />week missed
          </p>
        </section>
      ) : (
        <section className="wk-how" aria-label="How weeks count">
          <h2>How it works</h2>
          <p><span>{model.threshold} of {model.planned} days</span> keeps your week.</p>
          <p><span>Weeks in a row</span> build your run.</p>
        </section>
      )}
    </>
  );
}
