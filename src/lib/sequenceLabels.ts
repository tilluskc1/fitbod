/**
 * (#7) The strip as the plan's own days: today is the slot the sequence is up to, and the next
 * planned weekdays carry the following slots, in order. Every other day reads as a dash. `names` is
 * the plan's day names from the slot up next, so the strip can never disagree with Today or Plan.
 */
export function sequenceLabels(names: string[], todayIndex: number, planned: number[]): (string | null)[] {
  const out: (string | null)[] = Array(7).fill(null);
  if (names.length === 0 || todayIndex < 0) return out;
  const short = (name: string) => name.split(' ')[0].slice(0, 5);
  out[todayIndex] = short(names[0]);
  let next = 1;
  for (const day of planned) {
    if (day > todayIndex && day < 7) out[day] = short(names[next++ % names.length]);
  }
  return out;
}
