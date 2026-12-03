/**
 * (#520, S13) Sensible bounds for a weigh-in, in the stored units. Shared by the entry sheet and by
 * validation, so a value the sheet accepts always loads again.
 */
export const BODY_LIMITS = {
  weightKg: { min: 30, max: 300 },
  lengthCm: { min: 10, max: 250 },
} as const;

/** Twenty years of weekly weigh-ins, with room to spare. */
export const MAX_BODY_ENTRIES = 5000;
