/** (#520) The scale glyph for the Weekly check-in well: inline, so it renders offline without the icon font. */
export function ScaleIcon() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M12 3a9 9 0 0 0-9 9v7a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a9 9 0 0 0-9-9zm0 2a7 7 0 0 1 7 7h-3.5L12 15l-3.5-3H5a7 7 0 0 1 7-7z" />
    </svg>
  );
}

/**
 * (#520, S13) Today's Weekly check-in: shown while this Monday–Sunday week has no weigh-in, the week was not
 * skipped and no workout is open (the caller decides). Skip quiets this week only.
 */
export default function BodyCheckIn({ copy, onAdd, onSkip }: { copy: string; onAdd: () => void; onSkip: () => void }) {
  return (
    <section className="t7-card body-ci" aria-label="Weekly check-in">
      <div className="t7-head">
        <span className="t7-head__l">
          <span className="t7-ico"><ScaleIcon /></span>
          <h2>Weekly check-in</h2>
        </span>
        <span className="t7-head__r t7-head__r--small">Mondays</span>
      </div>
      <p className="body-ci__copy">{copy}</p>
      <button type="button" className="pill-primary" onClick={onAdd}>Add this week's numbers</button>
      <div className="body-ci__skip">
        <button type="button" className="body-link" onClick={onSkip}>Skip this week</button>
      </div>
    </section>
  );
}
