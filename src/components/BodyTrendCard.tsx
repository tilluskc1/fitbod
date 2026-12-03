import { useState } from 'react';
import type { BodyEntry, Unit } from '../types';
import { CHART, METRICS, availableMetrics, trend } from '../lib/bodyLog';
import type { BodyMetric } from '../lib/bodyLog';

const PlusIcon = () => (
  <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z" /></svg>
);

/** (#520) The quiet way in from Progress: the same sheet as Today's check-in. */
export function AddBodyButton({ onAdd }: { onAdd: () => void }) {
  return (
    <button type="button" className="secondary body-add" onClick={onAdd}>
      <PlusIcon />
      Add this week's numbers
    </button>
  );
}

/**
 * (#520, S13) Progress's body trend: Weight / Waist / Chest / Arm, the latest value, the change since the first
 * entry and a line through the entries that exist (a skipped week is no gap and no mark). One entry says what a
 * trend needs; no entry renders nothing (the caller shows only the Add button).
 */
export default function BodyTrendCard({ log, unit }: { log: BodyEntry[] | undefined; unit: Unit }) {
  const [picked, setPicked] = useState<BodyMetric>('weight');
  const available = availableMetrics(log);
  const metric = available[picked] ? picked : 'weight';
  const model = trend(log, metric, unit);
  if (!model.latest) return null;
  const path = model.points.map((point) => `${point.x},${point.y}`).join(' ');
  const lastPoint = model.points[model.points.length - 1];
  return (
    <section className="t7-card body-tr" aria-label="Body trend">
      <span className="body-eb">Body</span>
      <h2 className="body-tr__t">{model.title}</h2>
      <div className="body-seg" role="group" aria-label="Measure">
        {METRICS.map((item) => (
          <button
            key={item.metric}
            type="button"
            className={item.metric === metric ? 'on' : undefined}
            aria-pressed={item.metric === metric}
            disabled={!available[item.metric]}
            onClick={() => setPicked(item.metric)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="body-tr__hero">
        <span className="body-tr__big">{model.latest.value}</span>
        <span className="body-unit">{model.unitLabel} · {model.latest.date}</span>
      </div>
      {model.change ? (
        <>
          <p className="body-tr__delta">{model.change}</p>
          <svg className="body-tr__chart" viewBox={`0 0 ${CHART.width} ${CHART.height}`} role="img" aria-label={model.ariaLabel}>
            <defs>
              <linearGradient id="body-tr-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="body-tr__fill-top" />
                <stop offset="1" className="body-tr__fill-bottom" />
              </linearGradient>
            </defs>
            <line className="body-tr__axis" x1={CHART.left} x2={CHART.right} y1={CHART.base} y2={CHART.base} />
            <polygon points={`${CHART.left},${CHART.base} ${path} ${CHART.right},${CHART.base}`} fill="url(#body-tr-fill)" />
            <polyline className="body-tr__line" points={path} />
            {model.points.slice(0, -1).map((point) => (
              <circle key={point.date} className="body-tr__dot" cx={point.x} cy={point.y} r="4" />
            ))}
            {lastPoint && <circle className="body-tr__dot body-tr__dot--last" cx={lastPoint.x} cy={lastPoint.y} r="6" />}
          </svg>
          <div className="body-tr__axis-l" aria-hidden="true">
            {model.axis.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}
          </div>
        </>
      ) : (
        <p className="body-tr__one">
          {metric === 'weight'
            ? 'Log a second weigh-in to see a trend. One a week is enough.'
            : 'Log a second measurement to see a trend. One a week is enough.'}
        </p>
      )}
    </section>
  );
}
