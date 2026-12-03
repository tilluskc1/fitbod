import Icon from './ui/Icon';
import type { PushAvailability } from '../lib/push';
import { hourLabel } from '../lib/pushAsk';

/**
 * (S10, #517) Training settings › Reminders: Training reminders On/Off, Time and Missed-day nudge.
 * Blocked (permission denied) or waiting on the Home Screen app: a note says where to go, the rows dim
 * and take no taps, and nothing offers a button that cannot work. Unsupported: no section at all.
 */
interface Props {
  availability: PushAvailability | null;
  hour: number;
  nudge: boolean;
  /** "Mon · Tue · Thu": this week's planned weekdays. */
  weekdays: string;
  /** Where to turn notifications back on, when blocked. */
  blocked: { title: string; path: string };
  busy?: boolean;
  /** Call `enablePush` straight from this tap (iOS). */
  onTurnOn: () => void;
  onTurnOff: () => void;
  onHour: (hour: number) => void;
  onNudge: (on: boolean) => void;
}

const HOURS = Array.from({ length: 18 }, (_, index) => index + 5); // 5 AM to 10 PM

export default function RemindersSettings({ availability, hour, nudge, weekdays, blocked, busy = false, onTurnOn, onTurnOff, onHour, onNudge }: Props) {
  if (availability === null || availability === 'unsupported') return null;
  const live = availability === 'on' || availability === 'off';
  const on = availability === 'on';
  const need = availability === 'needs-install' ? 'Home Screen app only' : 'Needs permission';
  const hours = HOURS.includes(hour) ? HOURS : [...HOURS, hour].sort((a, b) => a - b);

  const toggle = (id: string, value: boolean, set: (next: boolean) => void, disabled: boolean) => (
    <div className="unit-toggle" role="group" aria-labelledby={id}>
      <button className={value && live ? 'on' : ''} aria-pressed={value && live} disabled={disabled} onClick={() => !value && set(true)}>
        On
      </button>
      <button
        className={!value || !live ? `on${live ? '' : ' is-neutral'}` : ''}
        aria-pressed={!value || !live}
        disabled={disabled}
        onClick={() => value && set(false)}
      >
        Off
      </button>
    </div>
  );

  return (
    <section className="settings-group" aria-labelledby="settings-reminders">
      <h3 className="settings-group__title" id="settings-reminders">
        Reminders
      </h3>
      {availability === 'denied' && (
        <p className="reminders-note" role="note">
          <Icon name="info" size={18} />
          <span>
            <b>{blocked.title}</b> {blocked.path}
          </span>
        </p>
      )}
      {availability === 'needs-install' && (
        <p className="reminders-note reminders-note--plain" role="note">
          <Icon name="info" size={18} />
          <span>
            <b>Add Home Strength to your Home Screen first.</b> iPhone only sends reminders to apps on your Home Screen. Turn them on in that app.
          </span>
        </p>
      )}
      <div className={`settings-card reminders-rows${live ? '' : ' is-off'}`} aria-disabled={live ? undefined : true}>
        <div className="settings-row">
          <span className="reminders-rows__l">
            <span id="reminders-label">Training reminders</span>
            <small>{live ? 'Planned days only' : need}</small>
          </span>
          {toggle('reminders-label', on, (next) => (next ? onTurnOn() : onTurnOff()), !live || busy)}
        </div>
        <div className="settings-row">
          <span className="reminders-rows__l">
            <label htmlFor="reminders-hour">Time</label>
            <small>{weekdays}</small>
          </span>
          <select
            id="reminders-hour"
            className="select"
            value={hour}
            disabled={!live}
            onChange={(event) => onHour(Number(event.target.value))}
          >
            {hours.map((value) => (
              <option key={value} value={value}>
                {hourLabel(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="settings-row">
          <span className="reminders-rows__l">
            <span id="nudge-label">Missed-day nudge</span>
            <small>{live ? 'Next morning, once · about the missed session' : need}</small>
          </span>
          {toggle('nudge-label', nudge, onNudge, !live)}
        </div>
      </div>
    </section>
  );
}
