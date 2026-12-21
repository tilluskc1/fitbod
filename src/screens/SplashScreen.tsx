import { useState } from 'react';
import { INSTALLED_FRESH } from '../lib/dataHome';
import { canSaveHere } from '../lib/storage';

const HERO_VIDEO = '/hero/splash.mp4';
const HERO_POSTER = '/hero/splash-poster.jpg';

/** Decorative hero: a muted loop, or only its still frame when motion is reduced. */
export function SplashHero({ reduceMotion }: { reduceMotion: boolean }) {
  if (reduceMotion) return <img className="splash__photo" src={HERO_POSTER} alt="" />;
  return (
    <video
      // iOS Safari autoplays only when the muted *attribute* is present; React sets just the property.
      ref={(el) => {
        if (el) el.defaultMuted = true;
      }}
      className="splash__photo"
      src={HERO_VIDEO}
      poster={HERO_POSTER}
      autoPlay
      muted
      loop
      playsInline
      preload="auto"
      disablePictureInPicture
      aria-hidden="true"
    />
  );
}

interface Props {
  onStart: () => void;
  /** (#258) Running as an installed Home Screen app: its storage starts empty, so offer a restore. */
  installed?: boolean;
  /** (#258) The validated restore Settings uses. */
  onRestore?: (file: File | undefined) => void;
}

/**
 * Cold-open screen. One action and one honest promise: the app starts working
 * before an account, a plan or a single logged set exists.
 */
export default function SplashScreen({ onStart, installed = false, onRestore }: Props) {
  const [reduceMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
  );
  // (design 24) Checked once on open: warn before setup instead of failing after it.
  const [canSave] = useState(() => canSaveHere());

  return (
    <div className="splash">
      <SplashHero reduceMotion={reduceMotion} />
      <span className="splash__shade" aria-hidden="true" />

      <div className="splash__inner">
        <span className="splash__brand">Home Strength</span>

        <div className="splash__lower">
        <div className="splash__copy">
          <h1 className="splash__title">Every set, accounted for.</h1>
          <p className="splash__sub">
            A strength coach for your phone.
            <span className="splash__sub-more"> It builds your plan from the gear, days and time you have, then tracks every set you log.</span>
          </p>
          {/* (ship-fix, P0-3) What it is and how it works, in three plain steps. No price, no user counts. */}
          {canSave && (
          <ol className="splash__steps">
            <li>Pick your gear, days and minutes.</li>
            <li>Get a plan split across your week, with sets and loads for each day.</li>
            <li>Log each set. Next time's targets come from your own history.</li>
          </ol>
          )}
        </div>

        <div className="splash__foot">
          {!canSave && (
            <p className="splash__blocked" role="alert">
              <b>This browser can't save your workouts.</b> Private browsing or blocked site data is on. You can look
              around, but everything is lost when you close the tab. Open this page in a normal tab to keep your plan.
            </p>
          )}
          <button className="pill-primary" onClick={onStart}>
            {canSave ? 'Get started' : 'Try it without saving'}
          </button>
          {!canSave ? null : installed && onRestore ? (
            // (#258) In place of the note, so the headline above keeps its place on the photo.
            <p className="splash__note splash__restore" role="note">
              {INSTALLED_FRESH}{' '}
              <label className="splash__restore-link">
                Restore backup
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
            </p>
          ) : (
            <span className="splash__note">No account. Your workouts stay on this phone; only anonymous usage counts are sent.</span>
          )}
          <nav className="splash__legal" aria-label="Policies">
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
          </nav>
        </div>
        </div>
      </div>
    </div>
  );
}
