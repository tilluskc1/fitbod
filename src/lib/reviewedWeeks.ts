/**
 * (#519, S12) Which Sunday reviews were dismissed: device-local week keys (Monday `YYYY-MM-DD`), never
 * part of AppState, the backup or the synced record, exactly like `hiddenResume.ts` (#430). Losing it
 * only means a review may show again on that Sunday. Only the latest `REVIEWED_KEEP` weeks are kept.
 */
export const REVIEWED_WEEKS_KEY = 'fitbod-clone-v1:reviewed-weeks';
export const REVIEWED_KEEP = 12;

type KeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function store(): KeyStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const WEEK_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** The dismissed week keys on this device, newest first; anything unreadable reads as none. */
export function readReviewedWeeks(from: KeyStore | null = store()): string[] {
  try {
    const raw = from?.getItem(REVIEWED_WEEKS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((item): item is string => typeof item === 'string' && WEEK_KEY.test(item)))]
      .sort()
      .reverse()
      .slice(0, REVIEWED_KEEP);
  } catch {
    return [];
  }
}

/** The list with `week` added (or removed), newest first and trimmed to `REVIEWED_KEEP`. */
export function withReviewedWeek(list: string[], week: string, reviewed: boolean): string[] {
  const rest = list.filter((item) => item !== week);
  return (reviewed ? [...rest, week] : rest).sort().reverse().slice(0, REVIEWED_KEEP);
}

/** Save the list. Best effort: a refusal only means the card may show again. */
export function writeReviewedWeeks(list: string[], to: KeyStore | null = store()): void {
  try {
    if (list.length === 0) to?.removeItem(REVIEWED_WEEKS_KEY);
    else to?.setItem(REVIEWED_WEEKS_KEY, JSON.stringify(list.slice(0, REVIEWED_KEEP)));
  } catch {
    // Storage refused: the review may simply show again.
  }
}
