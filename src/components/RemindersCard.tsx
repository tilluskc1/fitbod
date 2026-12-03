import { useState } from 'react';
import { BellIcon, CalendarIcon, FlameIcon, ShareIcon } from './ui/Icons';

/**
 * (S10, #517) Today's Allow reminders card, after the first finished workout (policy in lib/pushAsk).
 * On an iPhone browser tab, "Turn on reminders" shows the Add to Home Screen steps in the same card
 * instead: iOS sends web push only to a Home Screen app. The permission prompt comes only from the tap.
 */
interface Props {
  /** The example notification's title: the next planned day, "Upper body today · 35 min". */
  example: string;
  /** "7 AM": when reminders arrive. */
  time: string;
  /** iPhone Safari tab: the tap shows the install steps instead of asking. */
  needsInstall: boolean;
  /** Waiting on the permission prompt and the server. */
  busy?: boolean;
  onTurnOn: () => void;
  onNotNow: () => void;
  /** "Got it" after the install steps. */
  onGotIt: () => void;
}

export default function RemindersCard({ example, time, needsInstall, busy = false, onTurnOn, onNotNow, onGotIt }: Props) {
  const [steps, setSteps] = useState(false);

  if (steps) {
    return (
      <section className="t7-card reminders-card" aria-label="Reminders">
        <div className="reminders-card__head">
          <span className="reminders-well"><BellIcon /></span>
          <h3>Add to Home Screen first</h3>
        </div>
        <p className="reminders-card__lead">iPhone only sends reminders to apps on your Home Screen. It takes 20 seconds.</p>
        <ol className="reminders-steps">
          <li>
            <span>
              Tap Share <span className="reminders-steps__glyph"><ShareIcon size={20} /></span> in Safari
            </span>
          </li>
          <li><span>Choose Add to Home Screen</span></li>
          <li><span>Tap Add, top right</span></li>
          <li><span>Open Home Strength from your Home Screen</span></li>
        </ol>
        <button className="primary" onClick={onGotIt}>Got it</button>
        <div className="reminders-card__later">
          <button className="reminders-link" onClick={onNotNow}>Not now</button>
        </div>
      </section>
    );
  }

  return (
    <section className="t7-card reminders-card" aria-label="Reminders">
      <div className="reminders-card__head">
        <span className="reminders-well"><BellIcon /></span>
        <h3>Get a nudge on training days?</h3>
      </div>
      <div className="reminders-ban" aria-label="Example notification">
        <span className="reminders-ban__ico"><FlameIcon /></span>
        <span>
          <b>{example}</b>
          <small>Home Strength · at {time}</small>
        </span>
      </div>
      <ul className="reminders-list">
        <li>
          <span className="reminders-well reminders-well--small"><CalendarIcon /></span>
          <span>Never on rest days. The one exception: a nudge the morning after a missed planned day.</span>
        </li>
        <li>
          <span className="reminders-well reminders-well--small"><BellIcon size={16} /></span>
          <span>A chime when rest ends while the app is open.</span>
        </li>
      </ul>
      <button
        className="primary reminders-card__go"
        disabled={busy}
        onClick={() => {
          if (needsInstall) setSteps(true);
          else onTurnOn();
        }}
      >
        Turn on reminders
      </button>
      <div className="reminders-card__later">
        <button className="reminders-link" onClick={onNotNow} disabled={busy}>Not now</button>
      </div>
      <p className="reminders-card__fine">Change this any time in Settings.</p>
    </section>
  );
}
