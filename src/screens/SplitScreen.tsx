import { useState } from 'react';
import { BackIcon } from '../components/ui/Icons';
import WeekStrip, { DAY_TYPE_WORD } from '../components/WeekStrip';
import { daysSinceTrained, muscleRowState, MAP_MUSCLES, type MuscleRowState } from '../lib/muscleStatus';
import { withTodayInput, type WeekInput } from '../lib/weekRotation';
import { musclesOf, type Area } from '../lib/areas';
import { talkParse } from '../lib/todayTalk';
import { dayKey } from '../lib/plan';
import type { MuscleGroup, WorkoutRecord, WeekPlan } from '../types';
import './split.css';

interface Props {
  history: WorkoutRecord[];
  week: WeekPlan;
  now: Date;
  /** The composed preview applied for today: today's rotation, as the lifter described it (or not). */
  onApply: (result: { week: WeekPlan; focus?: MuscleGroup[]; skip?: MuscleGroup[]; shortOnTime: boolean }) => void;
  /** (#463's escape hatch, kept) "Choose a split myself": closes this screen and opens the existing Switch sheet. */
  onChooseMyself: () => void;
  onBack: () => void;
}

/** (#476 restyle) The row's state tag, separate from the raw days-since-trained numeral (shown on its own). */
const ROW_STATE_TAG: Record<MuscleRowState, string> = {
  sore: 'Sore · you said',
  overdue: 'Overdue → Abs added',
  rested: 'Rested',
};

const daysSinceLabel = (days: number | null): string =>
  days === null ? 'never trained' : days === 0 ? 'trained today' : `${days} day${days === 1 ? '' : 's'} since trained`;

/** (#476) The split screen's 3 canned chips, each a shorthand for a `WeekInput`; "Short on time" carries no muscle. */
const CHIPS: { label: string; areas?: Area[] }[] = [
  { label: 'Legs sore', areas: ['Legs'] },
  { label: 'Short on time' },
  { label: 'Back tight', areas: ['Back'] },
];

/**
 * (#476) The Split screen: Direction 2's muscle map plus Direction 4's rotation strip. A word (typed
 * here; voice is scoped out, #476) or a canned chip moves today's day type off whatever it names,
 * without touching the rest of the composed week (lesson 33) — `withTodayInput` is the only thing
 * allowed to do that, and it is given a live preview here, never a stored one, until "Start with
 * this plan" is pressed.
 */
export default function SplitScreen({ history, week, now, onApply, onChooseMyself, onBack }: Props) {
  const [text, setText] = useState('');
  const [onChips, setOnChips] = useState<Set<string>>(new Set());

  const toggleChip = (label: string) => {
    setOnChips((current) => {
      const next = new Set(current);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  };

  const parsed = text.trim() ? talkParse(text) : null;
  const typedSoreAreas: Area[] = [...(parsed?.sore ?? []), ...(parsed?.avoid ?? [])];
  const typedFocusAreas: Area[] = parsed?.train ?? [];
  const chipSoreAreas = CHIPS.filter((chip) => chip.areas && onChips.has(chip.label)).flatMap((chip) => chip.areas!);
  const shortOnTime = onChips.has('Short on time');

  const sore = musclesOf([...chipSoreAreas, ...typedSoreAreas]);
  const focus = musclesOf(typedFocusAreas);
  const weekInput: WeekInput = {
    ...(sore.length ? { sore } : {}),
    ...(focus.length ? { focus } : {}),
    shortOnTime,
  };

  const preview = withTodayInput(week, now, weekInput);
  const todayKey = dayKey(now);
  const previewToday = preview.days.find((day) => day.date === todayKey) ?? null;
  const described = sore.length > 0 || focus.length > 0 || shortOnTime;

  const headline = previewToday
    ? described
      ? `${DAY_TYPE_WORD[previewToday.type]} today.`
      : `${DAY_TYPE_WORD[previewToday.type]} today, your usual rotation.`
    : 'Your week.';

  const explainer = !described
    ? "Say what's going on today, or pick a chip below, and the map and the week move with it. The rest of the week stays as composed."
    : previewToday?.changedByYou
      ? `Today moved to ${DAY_TYPE_WORD[previewToday.type]} and only today changed; the rest of the week stays as composed.${shortOnTime ? ' Short on time pairs exercises into supersets.' : ''}`
      : "That didn't need to change today's rotation.";

  // Week-wide, on purpose: the map answers "is Core overdue, and has the composer already responded
  // this week" (the explainer card is about the whole week's composition), while Plan's own
  // `todayAbsAdded` answers a different question — "is today's session the one that covers it" —
  // so the two are deliberately scoped differently, not a bug to unify.
  const absAdded = preview.days.some((day) => day.type === 'Abs');
  const days = daysSinceTrained(history, now);
  const rows = MAP_MUSCLES.map((muscle) => {
    const daysAgo = days.get(muscle) ?? null;
    const state = muscleRowState(muscle, daysAgo, sore, absAdded);
    const tag = state === 'rested' && daysAgo === null ? 'Never trained' : ROW_STATE_TAG[state];
    return { muscle, daysAgo, state, tag };
  });

  return (
    <div className="screen no-tabs split-screen">
      <button className="text-link split-back" onClick={onBack}>
        <BackIcon />
        Plan
      </button>
      <span className="kicker">Your word moves the map.</span>
      <h1 className="page-title">{headline}</h1>

      <div className="chip-row" role="group" aria-label="Today, in a word">
        {CHIPS.map((chip) => (
          <button
            key={chip.label}
            type="button"
            className={`chip${onChips.has(chip.label) ? ' on' : ''}`}
            aria-pressed={onChips.has(chip.label)}
            onClick={() => toggleChip(chip.label)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="tt-tell">
        <label htmlFor="split-say" className="tt-hint">Or just tell me</label>
        <textarea
          id="split-say"
          className="tt-say"
          rows={2}
          value={text}
          placeholder="Legs are sore, short on time."
          onChange={(event) => setText(event.target.value)}
        />
      </div>

      <div className="split-map__head" aria-hidden="true">
        <span>Muscle</span>
        <span>Days since trained</span>
      </div>
      <div className="split-map" role="list" aria-label="Muscle status">
        {rows.map((row) => (
          <div className="split-map__row" role="listitem" key={row.muscle}>
            <span className="split-map__left">
              <span className="split-map__muscle">{row.muscle}</span>
              <span className={`split-map__state split-map__state--${row.state}`}>{row.tag}</span>
            </span>
            <span className="split-map__days" aria-label={daysSinceLabel(row.daysAgo)}>
              {row.daysAgo === null ? '–' : row.daysAgo}
            </span>
          </div>
        ))}
      </div>

      <p className="note-card">{explainer}</p>

      <WeekStrip week={preview} now={now} mode="compact" />

      <button
        type="button"
        className="primary"
        onClick={() => onApply({
          week: preview,
          ...(focus.length ? { focus } : {}),
          ...(sore.length ? { skip: sore } : {}),
          shortOnTime,
        })}
      >
        Start with this plan
      </button>
      <button type="button" className="text-link split-choose-myself" onClick={onChooseMyself}>
        Choose a split myself
      </button>
    </div>
  );
}
