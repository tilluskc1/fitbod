import { useState } from 'react';
import type { NextWeek, WeekReview } from '../lib/weeklyReview';
import './weeklyReview.css';

/** (#519) Inline glyphs, as S11's cards: the subset icon font carries none of them, and all render offline. */
function Close() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z" />
    </svg>
  );
}

function Trend() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M16 6l2.3 2.3-4.9 4.9-4-4L2 16.6 3.4 18l6-6 4 4 6.3-6.3L22 12V6z" />
    </svg>
  );
}

function Check() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" />
    </svg>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg className={open ? 'wr-row__chev is-open' : 'wr-row__chev'} width={16} height={16} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z" />
    </svg>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Sessions kept, Sets, PRs: a zero PR count is a muted 0, never a hidden tile. */
function Tiles({ review }: { review: WeekReview }) {
  return (
    <div className="wr-tiles">
      <div className="wr-tile">
        <small>Sessions kept</small>
        <b>{review.sessions}<span> of {review.planned}</span></b>
      </div>
      <div className={review.sets === 0 ? 'wr-tile wr-tile--zero' : 'wr-tile'}>
        <small>Sets</small>
        <b>{review.sets}</b>
      </div>
      <div className={review.prs === 0 ? 'wr-tile wr-tile--zero' : 'wr-tile'}>
        <small>PRs</small>
        <b>{review.prs}</b>
      </div>
    </div>
  );
}

/** (#519, S12) Today's Sunday review: this week's numbers, one coach line, next week, Got it. */
export function WeeklyReviewCard({ review, next, onDismiss }: { review: WeekReview; next: NextWeek; onDismiss: () => void }) {
  return (
    <section className="wr-card" aria-label="Week in review">
      <div className="wr-card__h">
        <h2 className="wr-card__eb">Week in review · {review.range}</h2>
        <button type="button" className="wr-card__x" aria-label="Dismiss review" onClick={onDismiss}>
          <Close />
        </button>
      </div>
      <Tiles review={review} />
      <p className="wr-say">{review.line}</p>
      {next.days > 0 && (
        <div className="wr-next">
          <b>Next week</b>
          {next.items.map((item) => (
            <span key={item}> · <span className="wr-nw">{item}</span></span>
          ))}
          <br />
          <span className="wr-muted">{plural(next.days, 'day')} · about {next.minutes} min each</span>
        </div>
      )}
      <button type="button" className="pill-primary wr-got" onClick={onDismiss}>Got it</button>
      <div className="wr-how">
        <Trend />
        <span>Saved in Progress, under Weeks, so you can read it again.</span>
      </div>
    </section>
  );
}

/** (#519) Progress › Weeks: the latest review in full, then earlier weeks that open to their coach line. */
export function ReviewWeeks({ weeks, reviewed }: { weeks: WeekReview[]; reviewed: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (weeks.length === 0) {
    return (
      <div className="wr-empty">
        <h2>No weekly reviews yet.</h2>
        <p>Your first one arrives on Sunday, after a week of training. It stays here once you close it.</p>
      </div>
    );
  }
  const [latest, ...earlier] = weeks;
  return (
    <div className="wr-weeks">
      <section className="wr-card" aria-label="Latest review">
        <div className="wr-card__h">
          <h2 className="wr-card__eb">{latest.range}</h2>
          {reviewed.includes(latest.weekStart) && <span className="wr-chip"><Check />Reviewed</span>}
        </div>
        <Tiles review={latest} />
        <p className="wr-say wr-say--last">{latest.line}</p>
      </section>
      {earlier.length > 0 && (
        <>
          <h3 className="wr-glab">Earlier weeks</h3>
          <ul className="wr-grp">
            {earlier.map((week) => {
              const shown = open === week.weekStart;
              return (
                <li key={week.weekStart}>
                  <button type="button" className="wr-row" aria-expanded={shown} onClick={() => setOpen(shown ? null : week.weekStart)}>
                    <span>
                      <b>{week.range}</b>
                      <small>{plural(week.sessions, 'session')} · {plural(week.sets, 'set')} · {plural(week.prs, 'PR')}</small>
                    </span>
                    <Chevron open={shown} />
                  </button>
                  {shown && <p className="wr-row__say">{week.line}</p>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
